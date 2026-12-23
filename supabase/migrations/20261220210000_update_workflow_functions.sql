-- CoopLedger: reviewed workflow function updates
-- Source: function-audit-review.sql (local-to-remote schema review)
-- Excludes the three obsolete deduction-refund functions.
-- Existing function ACLs are preserved by CREATE OR REPLACE FUNCTION.

SET check_function_bodies = off;

CREATE OR REPLACE FUNCTION public.allocate_payroll_deduction (
  p_import_record_id uuid,
  p_allocation_type  text,
  p_target_id        uuid,
  p_amount           numeric
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_member_id UUID;
    v_unallocated NUMERIC(12,2);
    v_import_type TEXT;
    v_payroll_period TEXT;
    v_import_status TEXT;
    v_target_member_id UUID;
    v_target_status TEXT;
    v_original_amount NUMERIC(12,2);
    v_total_repaid NUMERIC(12,2);
    v_remaining NUMERIC(12,2);
    v_allocation_id UUID;
BEGIN
    -- Confirm that the caller is an admin.
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
        AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Only administrators can allocate deductions.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Allocation amount must be greater than zero.';
    END IF;

    IF p_allocation_type NOT IN ('loan', 'commodity') THEN
        RAISE EXCEPTION 'Invalid allocation type.';
    END IF;

    -- Lock the imported deduction record.
    SELECT
        pir.member_id,
        pir.unallocated_amount,
        pi.import_type,
        pi.payroll_period,
        pi.status
    INTO
        v_member_id,
        v_unallocated,
        v_import_type,
        v_payroll_period,
        v_import_status
    FROM public.payroll_import_records pir
    JOIN public.payroll_imports pi
        ON pi.id = pir.import_id
    WHERE pir.id = p_import_record_id
    FOR UPDATE OF pir;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payroll deduction record not found.';
    END IF;

    IF v_member_id IS NULL THEN
        RAISE EXCEPTION 'This deduction has not been matched to a member.';
    END IF;

    IF v_import_status <> 'approved' THEN
        RAISE EXCEPTION 'The payroll import must be approved first.';
    END IF;

    IF v_import_type <> p_allocation_type THEN
        RAISE EXCEPTION 'Allocation type does not match the payroll import.';
    END IF;

    IF p_amount > v_unallocated THEN
        RAISE EXCEPTION 'Allocation exceeds the unallocated deduction amount.';
    END IF;

    -- Validate the selected loan.
    IF p_allocation_type = 'loan' THEN

        SELECT
            member_id,
            approved_amount,
            status
        INTO
            v_target_member_id,
            v_original_amount,
            v_target_status
        FROM public.loans
        WHERE id = p_target_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Loan record not found.';
        END IF;

        IF v_target_member_id <> v_member_id THEN
            RAISE EXCEPTION 'This loan does not belong to the selected member.';
        END IF;

        IF v_target_status NOT IN ('disbursed', 'repaying') THEN
            RAISE EXCEPTION 'This loan is not available for repayment allocation.';
        END IF;

        SELECT COALESCE(SUM(amount), 0)
        INTO v_total_repaid
        FROM public.loan_repayments
        WHERE loan_id = p_target_id;

    -- Validate the selected commodity purchase.
    ELSE

        SELECT
            member_id,
            total_cost,
            status
        INTO
            v_target_member_id,
            v_original_amount,
            v_target_status
        FROM public.commodity_requests
        WHERE id = p_target_id
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Commodity purchase record not found.';
        END IF;

        IF v_target_member_id <> v_member_id THEN
            RAISE EXCEPTION 'This purchase does not belong to the selected member.';
        END IF;

        IF v_target_status NOT IN ('issued', 'repaying') THEN
            RAISE EXCEPTION 'This commodity purchase is not available for repayment allocation.';
        END IF;

        SELECT COALESCE(SUM(amount), 0)
        INTO v_total_repaid
        FROM public.commodity_repayments
        WHERE commodity_request_id = p_target_id;

    END IF;

    v_remaining := v_original_amount - v_total_repaid;

    IF v_remaining <= 0 THEN
        RAISE EXCEPTION 'This account has already been fully repaid.';
    END IF;

    IF p_amount > v_remaining THEN
        RAISE EXCEPTION 'Allocation exceeds the remaining repayment balance.';
    END IF;

    -- Create the repayment and allocation together.
    IF p_allocation_type = 'loan' THEN

        INSERT INTO public.loan_repayments (
            loan_id,
            amount,
            payment_date,
            payroll_period,
            reference,
            payroll_import_record_id
        )
        VALUES (
            p_target_id,
            p_amount,
            CURRENT_DATE,
            v_payroll_period,
            'Payroll deduction allocation',
            p_import_record_id
        );

    ELSE

        INSERT INTO public.commodity_repayments (
            commodity_request_id,
            amount,
            payment_date,
            payroll_period,
            reference,
            payroll_import_record_id
        )
        VALUES (
            p_target_id,
            p_amount,
            CURRENT_DATE,
            v_payroll_period,
            'Payroll deduction allocation',
            p_import_record_id
        );

    END IF;

    INSERT INTO public.payroll_deduction_allocations (
        payroll_import_record_id,
        allocation_type,
        loan_id,
        commodity_request_id,
        amount,
        allocated_by
    )
    VALUES (
        p_import_record_id,
        p_allocation_type,
        CASE WHEN p_allocation_type = 'loan' THEN p_target_id ELSE NULL END,
        CASE WHEN p_allocation_type = 'commodity' THEN p_target_id ELSE NULL END,
        p_amount,
        auth.uid()
    )
    RETURNING id INTO v_allocation_id;

    -- Reduce the amount still available for allocation or refund.
    UPDATE public.payroll_import_records
    SET
        unallocated_amount = unallocated_amount - p_amount,
        processing_status = CASE
            WHEN unallocated_amount - p_amount = 0
            THEN 'processed'
            ELSE 'approved'
        END
    WHERE id = p_import_record_id;

    RETURN v_allocation_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.approve_payroll_import (
  p_import_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_import_type TEXT;
    v_payroll_period TEXT;
    v_import_status TEXT;
    v_record RECORD;
    v_target RECORD;
    v_remaining NUMERIC(12,2);
    v_outstanding NUMERIC(12,2);
    v_repaid NUMERIC(12,2);
    v_apply NUMERIC(12,2);
BEGIN
    -- Only administrators can approve payroll imports.
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Only administrators can approve payroll imports.';
    END IF;

    -- Lock and retrieve the payroll import.
    SELECT import_type, payroll_period, status
    INTO v_import_type, v_payroll_period, v_import_status
    FROM public.payroll_imports
    WHERE id = p_import_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payroll import not found.';
    END IF;

    IF v_import_status <> 'previewed' THEN
        RAISE EXCEPTION 'Only previewed payroll imports can be approved.';
    END IF;

    -- Approve the import first so the existing allocation
    -- function can process its deductions.
    UPDATE public.payroll_imports
    SET
        status = 'approved',
        approved_by = auth.uid(),
        approved_at = NOW()
    WHERE id = p_import_id;

    -- Process matched records only.
    -- Unmatched records remain untouched.
    FOR v_record IN
        SELECT
            id,
            member_id,
            amount,
            unallocated_amount
        FROM public.payroll_import_records
        WHERE import_id = p_import_id
          AND processing_status = 'matched'
        ORDER BY created_at, id
        FOR UPDATE
    LOOP

        IF v_record.member_id IS NULL THEN
            RAISE EXCEPTION 'A matched payroll record has no member.';
        END IF;

        IF v_record.amount IS NULL OR v_record.amount <= 0 THEN
            RAISE EXCEPTION 'A matched payroll record has an invalid amount.';
        END IF;

        -- SAVINGS PAYROLL
        -- Record contributions as completed immediately.
        IF v_import_type = 'savings' THEN

            INSERT INTO public.savings_transactions (
                member_id,
                transaction_type,
                amount,
                transaction_date,
                reference,
                status,
                description,
                payroll_import_record_id
            )
            VALUES (
                v_record.member_id,
                'contribution',
                v_record.amount,
                CURRENT_DATE,
                'Payroll contribution - ' || v_payroll_period,
                'completed',
                'Savings contribution from approved payroll import.',
                v_record.id
            );

            UPDATE public.payroll_import_records
            SET
                unallocated_amount = 0,
                processing_status = 'processed'
            WHERE id = v_record.id;

        -- LOAN AND COMMODITY PAYROLL
        ELSE

            v_remaining := COALESCE(
                v_record.unallocated_amount,
                v_record.amount
            );

            -- LOAN REPAYMENT: OLDEST LOAN FIRST.
            IF v_import_type = 'loan' THEN

                FOR v_target IN
                    SELECT id, approved_amount
                    FROM public.loans
                    WHERE member_id = v_record.member_id
                      AND status IN ('disbursed', 'repaying')
                    ORDER BY created_at ASC, id ASC
                    FOR UPDATE
                LOOP

                    EXIT WHEN v_remaining <= 0;

                    SELECT COALESCE(SUM(amount), 0)
                    INTO v_repaid
                    FROM public.loan_repayments
                    WHERE loan_id = v_target.id;

                    v_outstanding :=
                        v_target.approved_amount - v_repaid;

                    IF v_outstanding > 0 THEN

                        v_apply := LEAST(
                            v_remaining,
                            v_outstanding
                        );

                        PERFORM public.allocate_payroll_deduction(
                            v_record.id,
                            'loan',
                            v_target.id,
                            v_apply
                        );

                        v_remaining := v_remaining - v_apply;

                    END IF;

                END LOOP;

            -- COMMODITY REPAYMENT: OLDEST ISSUED REQUEST FIRST.
            ELSIF v_import_type = 'commodity' THEN

                FOR v_target IN
                    SELECT id, total_cost
                    FROM public.commodity_requests
                    WHERE member_id = v_record.member_id
                      AND status IN ('issued', 'repaying')
                    ORDER BY issued_at ASC NULLS LAST, created_at ASC, id ASC
                    FOR UPDATE
                LOOP

                    EXIT WHEN v_remaining <= 0;

                    SELECT COALESCE(SUM(amount), 0)
                    INTO v_repaid
                    FROM public.commodity_repayments
                    WHERE commodity_request_id = v_target.id;

                    v_outstanding :=
                        v_target.total_cost - v_repaid;

                    IF v_outstanding > 0 THEN

                        v_apply := LEAST(
                            v_remaining,
                            v_outstanding
                        );

                        PERFORM public.allocate_payroll_deduction(
                            v_record.id,
                            'commodity',
                            v_target.id,
                            v_apply
                        );

                        v_remaining := v_remaining - v_apply;

                    END IF;

                END LOOP;

            END IF;

            -- TRANSFER ANY EXCESS TO SAVINGS.
            IF v_remaining > 0 THEN

                INSERT INTO public.savings_transactions (
                    member_id,
                    transaction_type,
                    amount,
                    transaction_date,
                    reference,
                    status,
                    description,
                    payroll_import_record_id
                )
                VALUES (
                    v_record.member_id,
                    'contribution',
                    v_remaining,
                    CURRENT_DATE,
                    'Excess ' || v_import_type ||
                    ' deduction - ' || v_payroll_period,
                    'completed',
                    'Excess payroll deduction transferred to savings.',
                    v_record.id
                );

                UPDATE public.payroll_import_records
                SET
                    unallocated_amount = 0,
                    processing_status = 'processed'
                WHERE id = v_record.id;

            END IF;

        END IF;

    END LOOP;

END;
$function$;

CREATE OR REPLACE FUNCTION public.confirm_savings_withdrawal_payment (
  p_transaction_id    uuid,
  p_payment_reference text DEFAULT NULL::text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_status TEXT;
    v_transaction_type TEXT;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Only administrators can confirm withdrawal payments.';
    END IF;

    SELECT status, transaction_type
    INTO v_status, v_transaction_type
    FROM public.savings_transactions
    WHERE id = p_transaction_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Savings transaction not found.';
    END IF;

    IF v_transaction_type <> 'withdrawal' THEN
        RAISE EXCEPTION 'This transaction is not a withdrawal.';
    END IF;

    IF v_status <> 'approved' THEN
        RAISE EXCEPTION 'Only approved withdrawals can be confirmed as paid.';
    END IF;

    UPDATE public.savings_transactions
    SET
        status = 'completed',
        paid_by = auth.uid(),
        paid_at = NOW(),
        payment_reference = NULLIF(TRIM(p_payment_reference), '')
    WHERE id = p_transaction_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.disburse_approved_loan (
  p_request_id uuid
)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_request RECORD;
    v_loan_id UUID;
BEGIN
    -- Confirm administrator access
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Only administrators can disburse loans.';
    END IF;

    -- Lock the request to prevent duplicate disbursement
    SELECT *
    INTO v_request
    FROM public.loan_requests
    WHERE id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Loan request not found.';
    END IF;

    IF v_request.status <> 'approved' THEN
        RAISE EXCEPTION 'Only approved loan requests can be disbursed.';
    END IF;

    IF v_request.loan_id IS NOT NULL THEN
        RAISE EXCEPTION 'A loan has already been created for this request.';
    END IF;

    IF v_request.approved_amount IS NULL
       OR v_request.approved_amount <= 0 THEN
        RAISE EXCEPTION 'A valid approved amount is required.';
    END IF;

    IF v_request.repayment_months IS NULL
       OR v_request.repayment_months <= 0 THEN
        RAISE EXCEPTION 'A valid repayment period is required.';
    END IF;

    -- Create the loan record
    INSERT INTO public.loans (
        member_id,
        requested_amount,
        approved_amount,
        repayment_months,
        reason,
        status,
        approved_by,
        approved_at,
        disbursed_by,
        disbursed_at
    )
    VALUES (
        v_request.member_id,
        v_request.requested_amount,
        v_request.approved_amount,
        v_request.repayment_months,
        v_request.reason,
        'disbursed',
        COALESCE(v_request.reviewed_by, auth.uid()),
        COALESCE(v_request.reviewed_at, now()),
        auth.uid(),
        now()
    )
    RETURNING id INTO v_loan_id;

    -- Link the request to the new loan
    UPDATE public.loan_requests
    SET
        loan_id = v_loan_id,
        status = 'disbursed',
        updated_at = now()
    WHERE id = p_request_id;

    RETURN jsonb_build_object(
        'success', true,
        'message', 'Loan disbursed successfully.',
        'loan_id', v_loan_id,
        'request_id', p_request_id
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_single_active_commodity_request()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
BEGIN
    -- Lock both members when an administrator changes the member.
    IF TG_OP = 'UPDATE' AND OLD.member_id <> NEW.member_id THEN
        IF OLD.member_id < NEW.member_id THEN
            PERFORM pg_advisory_xact_lock(
                hashtextextended('commodity-request:' || OLD.member_id::text, 0)
            );
            PERFORM pg_advisory_xact_lock(
                hashtextextended('commodity-request:' || NEW.member_id::text, 0)
            );
        ELSE
            PERFORM pg_advisory_xact_lock(
                hashtextextended('commodity-request:' || NEW.member_id::text, 0)
            );
            PERFORM pg_advisory_xact_lock(
                hashtextextended('commodity-request:' || OLD.member_id::text, 0)
            );
        END IF;
    ELSE
        PERFORM pg_advisory_xact_lock(
            hashtextextended('commodity-request:' || NEW.member_id::text, 0)
        );
    END IF;

    -- Check for another pending or approved request.
    IF EXISTS (
        SELECT 1
        FROM public.commodity_requests cr
        WHERE cr.member_id = NEW.member_id
          AND cr.id IS DISTINCT FROM NEW.id
          AND cr.status IN ('pending', 'approved')
    ) THEN
        RAISE EXCEPTION
            'This member already has an active commodity request.';
    END IF;

    -- Check for an issued commodity with an outstanding balance.
    IF EXISTS (
        SELECT 1
        FROM public.commodity_requests cr
        WHERE cr.member_id = NEW.member_id
          AND cr.id IS DISTINCT FROM NEW.id
          AND cr.status IN ('issued', 'repaying', 'completed')
          AND (
              cr.total_cost IS NULL
              OR cr.total_cost > (
                  SELECT COALESCE(SUM(r.amount), 0)
                  FROM public.commodity_repayments r
                  WHERE r.commodity_request_id = cr.id
              )
          )
    ) THEN
        RAISE EXCEPTION
            'This member must fully repay their existing commodity before requesting another.';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.enforce_single_active_loan_request()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
BEGIN
    -- Lock the member records in a consistent order.
    -- This protects both inserts and changes to the member_id.
    IF TG_OP = 'UPDATE' AND OLD.member_id <> NEW.member_id THEN
        IF OLD.member_id < NEW.member_id THEN
            PERFORM pg_advisory_xact_lock(
                hashtextextended('loan-request:' || OLD.member_id::text, 0)
            );
            PERFORM pg_advisory_xact_lock(
                hashtextextended('loan-request:' || NEW.member_id::text, 0)
            );
        ELSE
            PERFORM pg_advisory_xact_lock(
                hashtextextended('loan-request:' || NEW.member_id::text, 0)
            );
            PERFORM pg_advisory_xact_lock(
                hashtextextended('loan-request:' || OLD.member_id::text, 0)
            );
        END IF;
    ELSE
        PERFORM pg_advisory_xact_lock(
            hashtextextended('loan-request:' || NEW.member_id::text, 0)
        );
    END IF;

    -- Check for another active loan request.
    IF EXISTS (
        SELECT 1
        FROM public.loan_requests lr
        WHERE lr.member_id = NEW.member_id
          AND lr.id IS DISTINCT FROM NEW.id
          AND (
              lr.status = 'pending'
              OR (
                  lr.status = 'approved'
                  AND lr.loan_id IS NULL
              )
          )
    ) THEN
        RAISE EXCEPTION
            'This member already has an active loan request.';
    END IF;

    -- Check for another loan with an outstanding balance.
    -- Exclude the loan linked to this request during disbursement.
    IF EXISTS (
        SELECT 1
        FROM public.loans l
        WHERE l.member_id = NEW.member_id
          AND l.id IS DISTINCT FROM NEW.loan_id
          AND l.status IN ('approved', 'disbursed', 'repaying', 'completed')
          AND l.approved_amount IS NOT NULL
          AND l.approved_amount > (
              SELECT COALESCE(SUM(r.amount), 0)
              FROM public.loan_repayments r
              WHERE r.loan_id = l.id
          )
    ) THEN
        RAISE EXCEPTION
            'This member must fully repay their existing loan before requesting another.';
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.initialize_unallocated_amount()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
DECLARE
    current_import_type TEXT;
BEGIN
    SELECT import_type
    INTO current_import_type
    FROM public.payroll_imports
    WHERE id = NEW.import_id;

    IF current_import_type IN ('loan', 'commodity') THEN
        NEW.unallocated_amount := NEW.amount;
    ELSE
        NEW.unallocated_amount := 0;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.issue_commodity_request (
  p_request_id uuid
)
  RETURNS jsonb
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_role TEXT;
    v_quantity INTEGER;
    v_status TEXT;
    v_commodity_name TEXT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    SELECT role
    INTO v_role
    FROM public.profiles
    WHERE id = auth.uid();

    IF v_role IS DISTINCT FROM 'admin' THEN
        RAISE EXCEPTION 'Only an administrator can issue commodities.';
    END IF;

    SELECT
        cr.approved_quantity,
        cr.status,
        cr.requested_commodity
    INTO
        v_quantity,
        v_status,
        v_commodity_name
    FROM public.commodity_requests cr
    WHERE cr.id = p_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Commodity request not found.';
    END IF;

    IF v_status <> 'approved' THEN
        RAISE EXCEPTION 'Only approved requests can be issued.';
    END IF;

    IF v_quantity IS NULL OR v_quantity <= 0 THEN
        RAISE EXCEPTION 'Approved quantity must be greater than zero.';
    END IF;

    UPDATE public.commodity_requests
    SET
        status = 'issued',
        issued_by = auth.uid(),
        issued_at = NOW(),
        updated_at = NOW()
    WHERE id = p_request_id;

    RETURN jsonb_build_object(
        'success', true,
        'request_id', p_request_id,
        'commodity', v_commodity_name,
        'quantity_issued', v_quantity
    );
END;
$function$;

CREATE OR REPLACE FUNCTION public.log_database_changes()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_old_data JSONB;
    v_new_data JSONB;
    v_record_id UUID;
    v_sensitive_fields TEXT[] := ARRAY[
        'ippis_number',
        'phone_number',
        'email',
        'file_number'
    ];
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_new_data := to_jsonb(NEW) - v_sensitive_fields;
        v_record_id := NEW.id;

    ELSIF TG_OP = 'UPDATE' THEN
        v_old_data := to_jsonb(OLD) - v_sensitive_fields;
        v_new_data := to_jsonb(NEW) - v_sensitive_fields;
        v_record_id := NEW.id;

    ELSIF TG_OP = 'DELETE' THEN
        v_old_data := to_jsonb(OLD) - v_sensitive_fields;
        v_record_id := OLD.id;
    END IF;

    INSERT INTO public.audit_logs (
        user_id,
        action,
        table_name,
        record_id,
        old_data,
        new_data,
        description
    )
    VALUES (
        auth.uid(),
        TG_OP,
        TG_TABLE_NAME,
        v_record_id,
        v_old_data,
        v_new_data,
        TG_OP || ' operation on ' || TG_TABLE_NAME
    );

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_direct_commodity_repayment (
  p_commodity_request_id uuid,
  p_amount               numeric,
  p_payment_date         date,
  p_reference            text    DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_member_id UUID;
    v_total_cost NUMERIC(12,2);
    v_status TEXT;
    v_total_repaid NUMERIC(12,2);
    v_remaining NUMERIC(12,2);
    v_repayment_id UUID;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
        AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Only administrators can record direct repayments.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be greater than zero.';
    END IF;

    IF p_payment_date IS NULL THEN
        RAISE EXCEPTION 'Payment date is required.';
    END IF;

    SELECT member_id, total_cost, status
    INTO v_member_id, v_total_cost, v_status
    FROM public.commodity_requests
    WHERE id = p_commodity_request_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Commodity purchase record not found.';
    END IF;

    IF v_status NOT IN ('issued', 'repaying') THEN
        RAISE EXCEPTION 'This commodity purchase is not available for repayment.';
    END IF;

    SELECT COALESCE(SUM(amount), 0)
    INTO v_total_repaid
    FROM public.commodity_repayments
    WHERE commodity_request_id = p_commodity_request_id;

    v_remaining := v_total_cost - v_total_repaid;

    IF p_amount > v_remaining THEN
        RAISE EXCEPTION 'Payment exceeds the outstanding commodity balance.';
    END IF;

    INSERT INTO public.commodity_repayments (
        commodity_request_id,
        amount,
        payment_date,
        reference
    )
    VALUES (
        p_commodity_request_id,
        p_amount,
        p_payment_date,
        p_reference
    )
    RETURNING id INTO v_repayment_id;

    RETURN v_repayment_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.record_direct_loan_repayment (
  p_loan_id      uuid,
  p_amount       numeric,
  p_payment_date date,
  p_reference    text    DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_member_id UUID;
    v_approved_amount NUMERIC(12,2);
    v_status TEXT;
    v_total_repaid NUMERIC(12,2);
    v_remaining NUMERIC(12,2);
    v_repayment_id UUID;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
        AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Only administrators can record direct repayments.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Payment amount must be greater than zero.';
    END IF;

    IF p_payment_date IS NULL THEN
        RAISE EXCEPTION 'Payment date is required.';
    END IF;

    SELECT member_id, approved_amount, status
    INTO v_member_id, v_approved_amount, v_status
    FROM public.loans
    WHERE id = p_loan_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Loan record not found.';
    END IF;

    IF v_status NOT IN ('disbursed', 'repaying') THEN
        RAISE EXCEPTION 'This loan is not available for repayment.';
    END IF;

    SELECT COALESCE(SUM(amount), 0)
    INTO v_total_repaid
    FROM public.loan_repayments
    WHERE loan_id = p_loan_id;

    v_remaining := v_approved_amount - v_total_repaid;

    IF p_amount > v_remaining THEN
        RAISE EXCEPTION 'Payment exceeds the outstanding loan balance.';
    END IF;

    INSERT INTO public.loan_repayments (
        loan_id,
        amount,
        payment_date,
        reference
    )
    VALUES (
        p_loan_id,
        p_amount,
        p_payment_date,
        p_reference
    )
    RETURNING id INTO v_repayment_id;

    RETURN v_repayment_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.review_savings_request (
  p_transaction_id uuid,
  p_decision       text
)
  RETURNS void
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_status TEXT;
    v_transaction_type TEXT;
    v_member_id UUID;
    v_amount NUMERIC;
    v_balance NUMERIC;
BEGIN
    -- Only administrators can review requests
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Only administrators can review savings requests.';
    END IF;

    -- Validate decision
    IF p_decision IS NULL
       OR p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected.';
    END IF;

    -- Lock the transaction
    SELECT status, transaction_type, member_id, amount
    INTO v_status, v_transaction_type, v_member_id, v_amount
    FROM public.savings_transactions
    WHERE id = p_transaction_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Savings request not found.';
    END IF;

    IF v_status <> 'pending' THEN
        RAISE EXCEPTION 'Only pending savings requests can be reviewed.';
    END IF;

    -- Check balance before approving withdrawals
    IF p_decision = 'approved'
       AND v_transaction_type = 'withdrawal' THEN

        -- Lock the member record to prevent simultaneous
        -- withdrawal approvals from using the same balance
        PERFORM 1
        FROM public.members
        WHERE id = v_member_id
        FOR UPDATE;

        -- Calculate available balance
        -- Approved withdrawals reserve funds
        SELECT COALESCE(
            SUM(
                CASE
                    WHEN transaction_type = 'contribution'
                         AND status = 'completed'
                    THEN amount

                    WHEN transaction_type = 'withdrawal'
                         AND status IN ('approved', 'completed')
                    THEN -amount

                    ELSE 0
                END
            ),
            0
        )
        INTO v_balance
        FROM public.savings_transactions
        WHERE member_id = v_member_id;

        IF v_amount > v_balance THEN
            RAISE EXCEPTION
                'Insufficient savings balance. Available balance: %',
                v_balance;
        END IF;
    END IF;

    -- Update request status
    UPDATE public.savings_transactions
    SET
        status = CASE
            WHEN p_decision = 'rejected' THEN 'rejected'
            WHEN v_transaction_type = 'contribution' THEN 'completed'
            ELSE 'approved'
        END,
        approved_by = auth.uid(),
        approved_at = NOW()
    WHERE id = p_transaction_id;

END;
$function$;

CREATE OR REPLACE FUNCTION public.save_payroll_import (
  p_payroll_period text,
  p_import_type    text,
  p_file_name      text,
  p_total_rows     integer,
  p_matched_rows   integer,
  p_unmatched_rows integer,
  p_duplicate_rows integer,
  p_total_amount   numeric,
  p_records        jsonb
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO 'public'
  AS $function$
DECLARE
  v_import_id uuid;
BEGIN
  -- Confirm that the user is logged in and is an admin.
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Administrator access required.';
  END IF;

  -- Validate the import details.
  IF p_payroll_period !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Invalid payroll period.';
  END IF;

  IF p_import_type NOT IN ('savings', 'loan', 'commodity') THEN
    RAISE EXCEPTION 'Invalid import type.';
  END IF;

  IF jsonb_typeof(p_records) <> 'array' THEN
    RAISE EXCEPTION 'Payroll records must be an array.';
  END IF;

  -- Validate the records before inserting anything.
  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_records) AS r(
      ippis_number text,
      amount numeric,
      member_id uuid,
      processing_status text
    )
    WHERE r.ippis_number IS NULL
       OR r.amount IS NULL
       OR r.amount < 0
       OR r.processing_status NOT IN ('matched', 'unmatched')
       OR (r.processing_status = 'matched' AND r.member_id IS NULL)
       OR (r.processing_status = 'unmatched' AND r.member_id IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'One or more payroll records are invalid.';
  END IF;

  -- Confirm that matched records belong to the supplied IPPIS numbers.
  IF EXISTS (
    SELECT 1
    FROM jsonb_to_recordset(p_records) AS r(
      ippis_number text,
      member_id uuid,
      processing_status text
    )
    WHERE r.processing_status = 'matched'
      AND NOT EXISTS (
        SELECT 1
        FROM public.members m
        WHERE m.id = r.member_id
          AND regexp_replace(trim(m.ippis_number), '\s', '', 'g')
              = regexp_replace(trim(r.ippis_number), '\s', '', 'g')
      )
  ) THEN
    RAISE EXCEPTION 'A matched record does not correspond to its member.';
  END IF;

  -- Create the import summary.
  INSERT INTO public.payroll_imports (
    import_type,
    payroll_period,
    file_name,
    status,
    total_rows,
    matched_rows,
    unmatched_rows,
    duplicate_rows,
    total_amount,
    uploaded_by
  )
  VALUES (
    p_import_type,
    p_payroll_period,
    p_file_name,
    'previewed',
    p_total_rows,
    p_matched_rows,
    p_unmatched_rows,
    p_duplicate_rows,
    p_total_amount,
    auth.uid()
  )
  RETURNING id INTO v_import_id;

  -- Save matched and unmatched records.
  INSERT INTO public.payroll_import_records (
    import_id,
    ippis_number,
    full_name,
    file_number,
    department,
    amount,
    member_id,
    processing_status
  )
  SELECT
    v_import_id,
    trim(r.ippis_number),
    r.full_name,
    r.file_number,
    r.department,
    r.amount,
    r.member_id,
    r.processing_status
  FROM jsonb_to_recordset(p_records) AS r(
    ippis_number text,
    full_name text,
    file_number text,
    department text,
    amount numeric,
    member_id uuid,
    processing_status text
  );

  RETURN v_import_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.submit_savings_request (
  p_transaction_type text,
  p_amount           numeric,
  p_description      text    DEFAULT NULL::text,
  p_reference        text    DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_member_id UUID;
    v_transaction_id UUID;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'You must be logged in.';
    END IF;

    IF p_transaction_type NOT IN ('contribution', 'withdrawal') THEN
        RAISE EXCEPTION 'Invalid savings transaction type.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Amount must be greater than zero.';
    END IF;

    SELECT m.id
    INTO v_member_id
    FROM public.profiles p
    JOIN public.members m ON m.id = p.member_id
    WHERE p.id = auth.uid()
      AND p.role = 'member'
      AND m.status = 'active';

    IF v_member_id IS NULL THEN
        RAISE EXCEPTION 'Active member account not found.';
    END IF;

    INSERT INTO public.savings_transactions (
        member_id,
        transaction_type,
        amount,
        description,
        reference,
        status
    )
    VALUES (
        v_member_id,
        p_transaction_type,
        p_amount,
        p_description,
        p_reference,
        'pending'
    )
    RETURNING id INTO v_transaction_id;

    RETURN v_transaction_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_repayment_status()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_old_id UUID;
    v_new_id UUID;
BEGIN
    IF TG_TABLE_NAME = 'loan_repayments' THEN

        -- Identify the affected loan(s).
        IF TG_OP = 'INSERT' THEN
            v_new_id := NEW.loan_id;
        ELSIF TG_OP = 'DELETE' THEN
            v_old_id := OLD.loan_id;
        ELSE
            v_old_id := OLD.loan_id;
            v_new_id := NEW.loan_id;
        END IF;

        -- Recalculate the old loan when necessary.
        IF v_old_id IS NOT NULL THEN
            UPDATE public.loans l
            SET status = CASE
                WHEN COALESCE((
                    SELECT SUM(r.amount)
                    FROM public.loan_repayments r
                    WHERE r.loan_id = l.id
                ), 0) = 0 THEN 'disbursed'
                WHEN COALESCE((
                    SELECT SUM(r.amount)
                    FROM public.loan_repayments r
                    WHERE r.loan_id = l.id
                ), 0) >= l.approved_amount THEN 'completed'
                ELSE 'repaying'
            END,
            updated_at = NOW()
            WHERE l.id = v_old_id;
        END IF;

        -- Recalculate the new loan if it is different.
        IF v_new_id IS NOT NULL
           AND v_new_id IS DISTINCT FROM v_old_id THEN
            UPDATE public.loans l
            SET status = CASE
                WHEN COALESCE((
                    SELECT SUM(r.amount)
                    FROM public.loan_repayments r
                    WHERE r.loan_id = l.id
                ), 0) = 0 THEN 'disbursed'
                WHEN COALESCE((
                    SELECT SUM(r.amount)
                    FROM public.loan_repayments r
                    WHERE r.loan_id = l.id
                ), 0) >= l.approved_amount THEN 'completed'
                ELSE 'repaying'
            END,
            updated_at = NOW()
            WHERE l.id = v_new_id;
        END IF;

    ELSIF TG_TABLE_NAME = 'commodity_repayments' THEN

        -- Identify the affected commodity request(s).
        IF TG_OP = 'INSERT' THEN
            v_new_id := NEW.commodity_request_id;
        ELSIF TG_OP = 'DELETE' THEN
            v_old_id := OLD.commodity_request_id;
        ELSE
            v_old_id := OLD.commodity_request_id;
            v_new_id := NEW.commodity_request_id;
        END IF;

        -- Recalculate the old commodity request.
        IF v_old_id IS NOT NULL THEN
            UPDATE public.commodity_requests cr
            SET status = CASE
                WHEN COALESCE((
                    SELECT SUM(r.amount)
                    FROM public.commodity_repayments r
                    WHERE r.commodity_request_id = cr.id
                ), 0) = 0 THEN 'issued'
                WHEN cr.total_cost IS NOT NULL
                 AND COALESCE((
                    SELECT SUM(r.amount)
                    FROM public.commodity_repayments r
                    WHERE r.commodity_request_id = cr.id
                ), 0) >= cr.total_cost THEN 'completed'
                ELSE 'repaying'
            END,
            updated_at = NOW()
            WHERE cr.id = v_old_id;
        END IF;

        -- Recalculate the new commodity request if different.
        IF v_new_id IS NOT NULL
           AND v_new_id IS DISTINCT FROM v_old_id THEN
            UPDATE public.commodity_requests cr
            SET status = CASE
                WHEN COALESCE((
                    SELECT SUM(r.amount)
                    FROM public.commodity_repayments r
                    WHERE r.commodity_request_id = cr.id
                ), 0) = 0 THEN 'issued'
                WHEN cr.total_cost IS NOT NULL
                 AND COALESCE((
                    SELECT SUM(r.amount)
                    FROM public.commodity_repayments r
                    WHERE r.commodity_request_id = cr.id
                ), 0) >= cr.total_cost THEN 'completed'
                ELSE 'repaying'
            END,
            updated_at = NOW()
            WHERE cr.id = v_new_id;
        END IF;

    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$function$;

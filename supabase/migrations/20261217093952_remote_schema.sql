SET local check_function_bodies = off;

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON SEQUENCES FROM "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON TABLES FROM "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON TABLES FROM "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON TABLES FROM "service_role";

CREATE SEQUENCE "public"."membership_number_seq" AS bigint INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1 NO CYCLE;

REVOKE ALL ON SEQUENCE "public"."membership_number_seq" FROM "anon", "service_role";

CREATE TABLE "public"."audit_logs" (
  "id"          uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"     uuid,
  "action"      text                     NOT NULL,
  "table_name"  text                     NOT NULL,
  "record_id"   uuid,
  "old_data"    jsonb,
  "new_data"    jsonb,
  "description" text,
  "created_at"  timestamp with time zone DEFAULT now(),
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."audit_logs"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."commodities" (
  "id"             uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "name"           text                     NOT NULL,
  "description"    text,
  "price"          numeric(12,2)            NOT NULL,
  "stock_quantity" integer                  NOT NULL DEFAULT 0,
  "is_available"   boolean                  NOT NULL DEFAULT true,
  "created_at"     timestamp with time zone DEFAULT now(),
  "updated_at"     timestamp with time zone DEFAULT now(),
  CONSTRAINT "commodities_pkey" PRIMARY KEY (id),
  CONSTRAINT "commodities_price_check" CHECK ((price > (0)::numeric)),
  CONSTRAINT "commodities_stock_quantity_check" CHECK ((stock_quantity >= 0))
);

ALTER TABLE "public"."commodities"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."commodity_repayments" (
  "id"                       uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "commodity_request_id"     uuid                     NOT NULL,
  "amount"                   numeric(12,2)            NOT NULL,
  "payment_date"             date                     NOT NULL DEFAULT CURRENT_DATE,
  "payroll_period"           text,
  "reference"                text,
  "created_at"               timestamp with time zone DEFAULT now(),
  "payroll_import_record_id" uuid,
  CONSTRAINT "commodity_repayments_amount_check" CHECK ((amount > (0)::numeric)),
  CONSTRAINT "commodity_repayments_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."commodity_repayments"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."commodity_requests" (
  "id"                  uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "member_id"           uuid                     NOT NULL,
  "commodity_id"        uuid,
  "requested_quantity"  integer                  NOT NULL,
  "approved_quantity"   integer,
  "approved_unit_price" numeric(12,2),
  "total_cost"          numeric(12,2),
  "repayment_months"    integer,
  "status"              text                     NOT NULL DEFAULT 'pending'::text,
  "approved_by"         uuid,
  "approved_at"         timestamp with time zone,
  "issued_by"           uuid,
  "issued_at"           timestamp with time zone,
  "created_at"          timestamp with time zone DEFAULT now(),
  "updated_at"          timestamp with time zone DEFAULT now(),
  "requested_commodity" text,
  CONSTRAINT "commodity_requests_approved_quantity_check" CHECK (((approved_quantity IS NULL) OR (approved_quantity > 0))),
  CONSTRAINT "commodity_requests_approved_unit_price_check" CHECK (((approved_unit_price IS NULL) OR (approved_unit_price > (0)::numeric))),
  CONSTRAINT "commodity_requests_pkey" PRIMARY KEY (id),
  CONSTRAINT "commodity_requests_repayment_months_check" CHECK (((repayment_months IS NULL) OR (repayment_months > 0))),
  CONSTRAINT "commodity_requests_requested_quantity_check" CHECK ((requested_quantity > 0)),
  CONSTRAINT "commodity_requests_status_check"
    CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'issued'::text, 'repaying'::text, 'completed'::text]))),
  CONSTRAINT "commodity_requests_total_cost_check" CHECK (((total_cost IS NULL) OR (total_cost > (0)::numeric)))
);

ALTER TABLE "public"."commodity_requests"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."deduction_refund_requests" (
  "id"                       uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "payroll_import_record_id" uuid                     NOT NULL,
  "member_id"                uuid                     NOT NULL,
  "amount"                   numeric(12,2)            NOT NULL,
  "reason"                   text,
  "status"                   text                     NOT NULL DEFAULT 'pending'::text,
  "reviewed_by"              uuid,
  "reviewed_at"              timestamp with time zone,
  "paid_by"                  uuid,
  "paid_at"                  timestamp with time zone,
  "payment_reference"        text,
  "created_at"               timestamp with time zone DEFAULT now(),
  CONSTRAINT "deduction_refund_requests_amount_check" CHECK ((amount > (0)::numeric)),
  CONSTRAINT "deduction_refund_requests_pkey" PRIMARY KEY (id),
  CONSTRAINT "deduction_refund_requests_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'paid'::text])))
);

ALTER TABLE "public"."deduction_refund_requests"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."loan_repayments" (
  "id"                       uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "loan_id"                  uuid                     NOT NULL,
  "amount"                   numeric(12,2)            NOT NULL,
  "payment_date"             date                     NOT NULL DEFAULT CURRENT_DATE,
  "payroll_period"           text,
  "reference"                text,
  "created_at"               timestamp with time zone DEFAULT now(),
  "payroll_import_record_id" uuid,
  CONSTRAINT "loan_repayments_amount_check" CHECK ((amount > (0)::numeric)),
  CONSTRAINT "loan_repayments_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."loan_repayments"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."loan_requests" (
  "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "member_id"        uuid                     NOT NULL,
  "requested_amount" numeric(12,2)            NOT NULL,
  "reason"           text                     NOT NULL,
  "approved_amount"  numeric(12,2),
  "repayment_months" integer,
  "status"           text                     NOT NULL DEFAULT 'pending'::text,
  "reviewed_by"      uuid,
  "reviewed_at"      timestamp with time zone,
  "loan_id"          uuid,
  "created_at"       timestamp with time zone DEFAULT now(),
  "updated_at"       timestamp with time zone DEFAULT now(),
  CONSTRAINT "loan_requests_approved_amount_check" CHECK (((approved_amount IS NULL) OR (approved_amount > (0)::numeric))),
  CONSTRAINT "loan_requests_loan_id_key" UNIQUE (loan_id),
  CONSTRAINT "loan_requests_pkey" PRIMARY KEY (id),
  CONSTRAINT "loan_requests_repayment_months_check" CHECK (((repayment_months IS NULL) OR (repayment_months > 0))),
  CONSTRAINT "loan_requests_requested_amount_check" CHECK ((requested_amount > (0)::numeric)),
  CONSTRAINT "loan_requests_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'disbursed'::text])))
);

ALTER TABLE "public"."loan_requests"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."loans" (
  "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "member_id"        uuid                     NOT NULL,
  "requested_amount" numeric(12,2)            NOT NULL,
  "approved_amount"  numeric(12,2),
  "repayment_months" integer,
  "reason"           text                     NOT NULL,
  "status"           text                     NOT NULL DEFAULT 'pending'::text,
  "approved_by"      uuid,
  "approved_at"      timestamp with time zone,
  "disbursed_at"     timestamp with time zone,
  "disbursed_by"     uuid,
  "created_at"       timestamp with time zone DEFAULT now(),
  "updated_at"       timestamp with time zone DEFAULT now(),
  CONSTRAINT "loans_approved_amount_check" CHECK (((approved_amount IS NULL) OR (approved_amount > (0)::numeric))),
  CONSTRAINT "loans_pkey" PRIMARY KEY (id),
  CONSTRAINT "loans_repayment_months_check" CHECK (((repayment_months IS NULL) OR (repayment_months > 0))),
  CONSTRAINT "loans_requested_amount_check" CHECK ((requested_amount > (0)::numeric)),
  CONSTRAINT "loans_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'disbursed'::text, 'repaying'::text, 'completed'::text])))
);

ALTER TABLE "public"."loans"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."members" (
  "id"                uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "membership_id"     text                     DEFAULT ('NAT-'::text || lpad((nextval('public.membership_number_seq'::regclass))::text, 5, '0'::text)),
  "full_name"         text                     NOT NULL,
  "ippis_number"      text                     NOT NULL,
  "file_number"       text,
  "department"        text,
  "phone_number"      text,
  "email"             text,
  "registration_date" date                     DEFAULT CURRENT_DATE,
  "status"            text                     DEFAULT 'active'::text,
  "created_at"        timestamp with time zone DEFAULT now(),
  "updated_at"        timestamp with time zone DEFAULT now(),
  CONSTRAINT "members_ippis_number_key" UNIQUE (ippis_number),
  CONSTRAINT "members_membership_id_key" UNIQUE (membership_id),
  CONSTRAINT "members_pkey" PRIMARY KEY (id),
  CONSTRAINT "members_status_check" CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text])))
);

ALTER TABLE "public"."members"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."notifications" (
  "id"                uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "user_id"           uuid                     NOT NULL,
  "title"             text                     NOT NULL,
  "message"           text                     NOT NULL,
  "notification_type" text                     NOT NULL,
  "is_read"           boolean                  NOT NULL DEFAULT false,
  "created_at"        timestamp with time zone DEFAULT now(),
  CONSTRAINT "notifications_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."notifications"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."payroll_deduction_allocations" (
  "id"                       uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "payroll_import_record_id" uuid                     NOT NULL,
  "allocation_type"          text                     NOT NULL,
  "loan_id"                  uuid,
  "commodity_request_id"     uuid,
  "amount"                   numeric(12,2)            NOT NULL,
  "allocated_by"             uuid,
  "allocated_at"             timestamp with time zone DEFAULT now(),
  CONSTRAINT "payroll_deduction_allocations_allocation_type_check" CHECK ((allocation_type = ANY (ARRAY['loan'::text, 'commodity'::text]))),
  CONSTRAINT "payroll_deduction_allocations_amount_check" CHECK ((amount > (0)::numeric)),
  CONSTRAINT "payroll_deduction_allocations_check" CHECK ((((allocation_type = 'loan'::text) AND (loan_id IS
    NOT NULL) AND (commodity_request_id IS NULL)) OR ((allocation_type = 'commodity'::text) AND (commodity_request_id IS NOT NULL) AND (loan_id IS NULL)))),
  CONSTRAINT "payroll_deduction_allocations_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."payroll_deduction_allocations"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."payroll_import_records" (
  "id"                 uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "import_id"          uuid                     NOT NULL,
  "ippis_number"       text                     NOT NULL,
  "full_name"          text,
  "file_number"        text,
  "department"         text,
  "amount"             numeric(12,2)            NOT NULL,
  "member_id"          uuid,
  "processing_status"  text                     NOT NULL DEFAULT 'pending'::text,
  "issue_description"  text,
  "created_at"         timestamp with time zone DEFAULT now(),
  "unallocated_amount" numeric(12,2)            NOT NULL DEFAULT 0,
  CONSTRAINT "payroll_import_records_pkey" PRIMARY KEY (id),
  CONSTRAINT "payroll_import_records_processing_status_check"
    CHECK
    ((processing_status = ANY (ARRAY['pending'::text, 'matched'::text, 'unmatched'::text, 'duplicate'::text, 'invalid'::text, 'approved'::text, 'processed'::text,
    'rejected'::text]))),
  CONSTRAINT "payroll_import_records_unallocated_amount_check" CHECK ((unallocated_amount >= (0)::numeric)),
  CONSTRAINT "payroll_records_unallocated_limit" CHECK ((unallocated_amount <= amount))
);

ALTER TABLE "public"."payroll_import_records"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."payroll_imports" (
  "id"             uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "import_type"    text                     NOT NULL,
  "payroll_period" text                     NOT NULL,
  "file_name"      text                     NOT NULL,
  "file_path"      text,
  "status"         text                     NOT NULL DEFAULT 'uploaded'::text,
  "total_rows"     integer                  DEFAULT 0,
  "matched_rows"   integer                  DEFAULT 0,
  "unmatched_rows" integer                  DEFAULT 0,
  "duplicate_rows" integer                  DEFAULT 0,
  "total_amount"   numeric(14,2)            DEFAULT 0,
  "uploaded_by"    uuid,
  "approved_by"    uuid,
  "uploaded_at"    timestamp with time zone DEFAULT now(),
  "approved_at"    timestamp with time zone,
  "notes"          text,
  CONSTRAINT "payroll_imports_import_type_check" CHECK ((import_type = ANY (ARRAY['savings'::text, 'commodity'::text, 'loan'::text]))),
  CONSTRAINT "payroll_imports_pkey" PRIMARY KEY (id),
  CONSTRAINT "payroll_imports_status_check" CHECK ((status = ANY (ARRAY['uploaded'::text, 'previewed'::text, 'approved'::text, 'rejected'::text, 'failed'::text])))
);

ALTER TABLE "public"."payroll_imports"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."profiles" (
  "id"         uuid                     NOT NULL,
  "member_id"  uuid,
  "role"       text                     NOT NULL DEFAULT 'member'::text,
  "created_at" timestamp with time zone DEFAULT now(),
  CONSTRAINT "profiles_check" CHECK ((((role = 'admin'::text) AND (member_id IS NULL)) OR ((role = 'member'::text) AND (member_id IS NOT NULL)))),
  CONSTRAINT "profiles_member_id_key" UNIQUE (member_id),
  CONSTRAINT "profiles_pkey" PRIMARY KEY (id),
  CONSTRAINT "profiles_role_check" CHECK ((role = ANY (ARRAY['admin'::text, 'member'::text])))
);

ALTER TABLE "public"."profiles"
  ENABLE ROW LEVEL SECURITY;

CREATE TABLE "public"."savings_transactions" (
  "id"                       uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "member_id"                uuid                     NOT NULL,
  "transaction_type"         text                     NOT NULL,
  "amount"                   numeric(12,2)            NOT NULL,
  "transaction_date"         date                     NOT NULL DEFAULT CURRENT_DATE,
  "reference"                text,
  "status"                   text                     NOT NULL DEFAULT 'pending'::text,
  "description"              text,
  "created_at"               timestamp with time zone DEFAULT now(),
  "approved_by"              uuid,
  "approved_at"              timestamp with time zone,
  "paid_by"                  uuid,
  "paid_at"                  timestamp with time zone,
  "payment_reference"        text,
  "payroll_import_record_id" uuid,
  CONSTRAINT "savings_transactions_amount_check" CHECK ((amount > (0)::numeric)),
  CONSTRAINT "savings_transactions_pkey" PRIMARY KEY (id),
  CONSTRAINT "savings_transactions_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'completed'::text]))),
  CONSTRAINT "savings_transactions_transaction_type_check" CHECK ((transaction_type = ANY (ARRAY['contribution'::text, 'withdrawal'::text])))
);

ALTER TABLE "public"."savings_transactions"
  ENABLE ROW LEVEL SECURITY;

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

REVOKE ALL ON FUNCTION "public"."allocate_payroll_deduction"(uuid, text, uuid, numeric) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."approve_payroll_import"(uuid) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.confirm_deduction_refund_payment (
  p_refund_id         uuid,
  p_payment_reference text DEFAULT NULL::text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_import_record_id UUID;
    v_amount NUMERIC(12,2);
    v_unallocated NUMERIC(12,2);
    v_status TEXT;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
        AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Only administrators can confirm refund payments.';
    END IF;

    SELECT
        payroll_import_record_id,
        amount,
        status
    INTO
        v_import_record_id,
        v_amount,
        v_status
    FROM public.deduction_refund_requests
    WHERE id = p_refund_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Refund request not found.';
    END IF;

    IF v_status <> 'approved' THEN
        RAISE EXCEPTION 'Only approved refund requests can be paid.';
    END IF;

    SELECT unallocated_amount
    INTO v_unallocated
    FROM public.payroll_import_records
    WHERE id = v_import_record_id
    FOR UPDATE;

    IF NOT FOUND OR v_amount > v_unallocated THEN
        RAISE EXCEPTION 'Insufficient unallocated balance for this refund.';
    END IF;

    UPDATE public.payroll_import_records
    SET unallocated_amount = unallocated_amount - v_amount
    WHERE id = v_import_record_id;

    UPDATE public.deduction_refund_requests
    SET
        status = 'paid',
        paid_by = auth.uid(),
        paid_at = NOW(),
        payment_reference = p_payment_reference
    WHERE id = p_refund_id;

    RETURN p_refund_id;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."confirm_deduction_refund_payment"(uuid, text) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."confirm_savings_withdrawal_payment"(uuid, text) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."disburse_approved_loan"(uuid) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."enforce_single_active_commodity_request"() FROM "anon", "authenticated", "service_role";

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

REVOKE ALL ON FUNCTION "public"."enforce_single_active_loan_request"() FROM "anon", "authenticated", "service_role";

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

REVOKE ALL ON FUNCTION "public"."initialize_unallocated_amount"() FROM "anon", "authenticated", "service_role";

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

REVOKE ALL ON FUNCTION "public"."issue_commodity_request"(uuid) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."log_database_changes"() FROM "anon", "authenticated", "service_role";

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

REVOKE ALL ON FUNCTION "public"."record_direct_commodity_repayment"(uuid, numeric, date, text) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."record_direct_loan_repayment"(uuid, numeric, date, text) FROM PUBLIC, "anon", "service_role";

CREATE OR REPLACE FUNCTION public.review_deduction_refund (
  p_refund_id uuid,
  p_decision  text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
  AS $function$
DECLARE
    v_status TEXT;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
        AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Only administrators can review refund requests.';
    END IF;

    IF p_decision NOT IN ('approved', 'rejected') THEN
        RAISE EXCEPTION 'Decision must be approved or rejected.';
    END IF;

    SELECT status
    INTO v_status
    FROM public.deduction_refund_requests
    WHERE id = p_refund_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Refund request not found.';
    END IF;

    IF v_status <> 'pending' THEN
        RAISE EXCEPTION 'Only pending refund requests can be reviewed.';
    END IF;

    UPDATE public.deduction_refund_requests
    SET
        status = p_decision,
        reviewed_by = auth.uid(),
        reviewed_at = NOW()
    WHERE id = p_refund_id;

    RETURN p_refund_id;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."review_deduction_refund"(uuid, text) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."review_savings_request"(uuid, text) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."save_payroll_import"(text, text, text, integer, integer, integer, integer, numeric, jsonb) FROM "anon", "service_role";

CREATE OR REPLACE FUNCTION public.submit_deduction_refund_request (
  p_import_record_id uuid,
  p_amount           numeric,
  p_reason           text    DEFAULT NULL::text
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
    v_requested NUMERIC(12,2);
    v_refund_id UUID;
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
        AND role = 'member'
    ) THEN
        RAISE EXCEPTION 'Only members can submit refund requests.';
    END IF;

    IF p_amount IS NULL OR p_amount <= 0 THEN
        RAISE EXCEPTION 'Refund amount must be greater than zero.';
    END IF;

    SELECT member_id
    INTO v_member_id
    FROM public.profiles
    WHERE id = auth.uid();

    SELECT
        pir.member_id,
        pir.unallocated_amount,
        pi.import_type
    INTO
        v_member_id,
        v_unallocated,
        v_import_type
    FROM public.payroll_import_records pir
    JOIN public.payroll_imports pi
        ON pi.id = pir.import_id
    WHERE pir.id = p_import_record_id
    AND pir.member_id = v_member_id
    FOR UPDATE OF pir;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Deduction record not found for this member.';
    END IF;

    IF v_import_type NOT IN ('loan', 'commodity') THEN
        RAISE EXCEPTION 'Refunds are only available for loan or commodity deductions.';
    END IF;

    SELECT COALESCE(SUM(amount), 0)
    INTO v_requested
    FROM public.deduction_refund_requests
    WHERE payroll_import_record_id = p_import_record_id
    AND status IN ('pending', 'approved');

    IF p_amount > v_unallocated - v_requested THEN
        RAISE EXCEPTION 'Refund request exceeds the available unallocated amount.';
    END IF;

    INSERT INTO public.deduction_refund_requests (
        payroll_import_record_id,
        member_id,
        amount,
        reason
    )
    VALUES (
        p_import_record_id,
        v_member_id,
        p_amount,
        p_reason
    )
    RETURNING id INTO v_refund_id;

    RETURN v_refund_id;
END;
$function$;

REVOKE ALL ON FUNCTION "public"."submit_deduction_refund_request"(uuid, numeric, text) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."submit_savings_request"(text, numeric, text, text) FROM PUBLIC, "anon", "service_role";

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

REVOKE ALL ON FUNCTION "public"."update_repayment_status"() FROM "anon", "authenticated", "service_role";

ALTER TABLE "public"."audit_logs"
  ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id);

ALTER TABLE "public"."commodity_requests"
  ADD CONSTRAINT "commodity_requests_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES auth.users(id);

ALTER TABLE "public"."commodity_requests"
  ADD CONSTRAINT "commodity_requests_commodity_id_fkey" FOREIGN KEY (commodity_id) REFERENCES public.commodities(id);

ALTER TABLE "public"."commodity_requests"
  ADD CONSTRAINT "commodity_requests_issued_by_fkey" FOREIGN KEY (issued_by) REFERENCES auth.users(id);

ALTER TABLE "public"."commodity_repayments"
  ADD CONSTRAINT "commodity_repayments_commodity_request_id_fkey" FOREIGN KEY (commodity_request_id) REFERENCES public.commodity_requests(id);

ALTER TABLE "public"."deduction_refund_requests"
  ADD CONSTRAINT "deduction_refund_requests_paid_by_fkey" FOREIGN KEY (paid_by) REFERENCES auth.users(id);

ALTER TABLE "public"."deduction_refund_requests"
  ADD CONSTRAINT "deduction_refund_requests_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);

ALTER TABLE "public"."loan_requests"
  ADD CONSTRAINT "loan_requests_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES auth.users(id);

ALTER TABLE "public"."loans"
  ADD CONSTRAINT "loans_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES auth.users(id);

ALTER TABLE "public"."loans"
  ADD CONSTRAINT "loans_disbursed_by_fkey" FOREIGN KEY (disbursed_by) REFERENCES auth.users(id);

ALTER TABLE "public"."loan_repayments"
  ADD CONSTRAINT "loan_repayments_loan_id_fkey" FOREIGN KEY (loan_id) REFERENCES public.loans(id);

ALTER TABLE "public"."loan_requests"
  ADD CONSTRAINT "loan_requests_loan_id_fkey" FOREIGN KEY (loan_id) REFERENCES public.loans(id);

ALTER TABLE "public"."commodity_requests"
  ADD CONSTRAINT "commodity_requests_member_id_fkey" FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE "public"."deduction_refund_requests"
  ADD CONSTRAINT "deduction_refund_requests_member_id_fkey" FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE "public"."loan_requests"
  ADD CONSTRAINT "loan_requests_member_id_fkey" FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE "public"."loans"
  ADD CONSTRAINT "loans_member_id_fkey" FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE "public"."notifications"
  ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."payroll_deduction_allocations"
  ADD CONSTRAINT "payroll_deduction_allocations_allocated_by_fkey" FOREIGN KEY (allocated_by) REFERENCES auth.users(id);

ALTER TABLE "public"."payroll_deduction_allocations"
  ADD CONSTRAINT "payroll_deduction_allocations_commodity_request_id_fkey" FOREIGN KEY (commodity_request_id) REFERENCES public.commodity_requests(id);

ALTER TABLE "public"."payroll_deduction_allocations"
  ADD CONSTRAINT "payroll_deduction_allocations_loan_id_fkey" FOREIGN KEY (loan_id) REFERENCES public.loans(id);

ALTER TABLE "public"."payroll_import_records"
  ADD CONSTRAINT "payroll_import_records_member_id_fkey" FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE "public"."commodity_repayments"
  ADD CONSTRAINT "commodity_repayments_payroll_import_record_id_fkey" FOREIGN KEY (payroll_import_record_id) REFERENCES public.payroll_import_records(id);

ALTER TABLE "public"."deduction_refund_requests"
  ADD CONSTRAINT "deduction_refund_requests_payroll_import_record_id_fkey" FOREIGN KEY (payroll_import_record_id) REFERENCES public.payroll_import_records(id);

ALTER TABLE "public"."loan_repayments"
  ADD CONSTRAINT "loan_repayments_payroll_import_record_id_fkey" FOREIGN KEY (payroll_import_record_id) REFERENCES public.payroll_import_records(id);

ALTER TABLE "public"."payroll_deduction_allocations"
  ADD CONSTRAINT "payroll_deduction_allocations_payroll_import_record_id_fkey" FOREIGN KEY (payroll_import_record_id) REFERENCES public.payroll_import_records(id);

ALTER TABLE "public"."payroll_imports"
  ADD CONSTRAINT "payroll_imports_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES auth.users(id);

ALTER TABLE "public"."payroll_import_records"
  ADD CONSTRAINT "payroll_import_records_import_id_fkey" FOREIGN KEY (import_id) REFERENCES public.payroll_imports(id);

ALTER TABLE "public"."payroll_imports"
  ADD CONSTRAINT "payroll_imports_uploaded_by_fkey" FOREIGN KEY (uploaded_by) REFERENCES auth.users(id);

ALTER TABLE "public"."profiles"
  ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE "public"."profiles"
  ADD CONSTRAINT "profiles_member_id_fkey" FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE "public"."savings_transactions"
  ADD CONSTRAINT "savings_transactions_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."savings_transactions"
  ADD CONSTRAINT "savings_transactions_member_id_fkey" FOREIGN KEY (member_id) REFERENCES public.members(id);

ALTER TABLE "public"."savings_transactions"
  ADD CONSTRAINT "savings_transactions_paid_by_fkey" FOREIGN KEY (paid_by) REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE "public"."savings_transactions"
  ADD CONSTRAINT "savings_transactions_payroll_import_record_id_fkey" FOREIGN KEY (payroll_import_record_id) REFERENCES public.payroll_import_records(id);

CREATE VIEW "public"."member_savings_balances" WITH (security_invoker=true) AS  SELECT m.id AS member_id,
    m.membership_id,
    m.full_name,
    COALESCE(sum(
        CASE
            WHEN ((st.transaction_type = 'contribution'::text) AND (st.status = 'completed'::text)) THEN st.amount
            WHEN ((st.transaction_type = 'withdrawal'::text) AND (st.status = 'completed'::text)) THEN (- st.amount)
            ELSE (0)::numeric
        END), (0)::numeric) AS savings_balance
   FROM (public.members m
     LEFT JOIN public.savings_transactions st ON ((st.member_id = m.id)))
  GROUP BY m.id, m.membership_id, m.full_name;

REVOKE ALL ON TABLE "public"."member_savings_balances" FROM "anon";

CREATE INDEX idx_audit_logs_user_id ON public.audit_logs USING btree (user_id);

CREATE INDEX idx_commodity_repayments_import_record ON public.commodity_repayments USING btree (payroll_import_record_id);

CREATE INDEX idx_commodity_repayments_request_id ON public.commodity_repayments USING btree (commodity_request_id);

CREATE INDEX idx_commodity_requests_approved_by ON public.commodity_requests USING btree (approved_by);

CREATE INDEX idx_commodity_requests_commodity_id ON public.commodity_requests USING btree (commodity_id);

CREATE INDEX idx_commodity_requests_issued_by ON public.commodity_requests USING btree (issued_by);

CREATE INDEX idx_commodity_requests_member_id ON public.commodity_requests USING btree (member_id);

CREATE INDEX idx_deduction_allocations_commodity ON public.payroll_deduction_allocations USING btree (commodity_request_id);

CREATE INDEX idx_deduction_allocations_import_record ON public.payroll_deduction_allocations USING btree (payroll_import_record_id);

CREATE INDEX idx_deduction_allocations_loan ON public.payroll_deduction_allocations USING btree (loan_id);

CREATE INDEX idx_deduction_allocations_type ON public.payroll_deduction_allocations USING btree (allocation_type);

CREATE INDEX idx_loan_repayments_import_record ON public.loan_repayments USING btree (payroll_import_record_id);

CREATE INDEX idx_loan_repayments_loan_id ON public.loan_repayments USING btree (loan_id);

CREATE INDEX idx_loan_requests_member_id ON public.loan_requests USING btree (member_id);

CREATE INDEX idx_loan_requests_reviewed_by ON public.loan_requests USING btree (reviewed_by);

CREATE INDEX idx_loans_approved_by ON public.loans USING btree (approved_by);

CREATE INDEX idx_loans_disbursed_by ON public.loans USING btree (disbursed_by);

CREATE INDEX idx_loans_member_id ON public.loans USING btree (member_id);

CREATE INDEX idx_notifications_user_id ON public.notifications USING btree (user_id);

CREATE INDEX idx_payroll_imports_approved_by ON public.payroll_imports USING btree (approved_by);

CREATE INDEX idx_payroll_imports_period_type ON public.payroll_imports USING btree (payroll_period, import_type);

CREATE INDEX idx_payroll_imports_uploaded_by ON public.payroll_imports USING btree (uploaded_by);

CREATE INDEX idx_payroll_records_import_id ON public.payroll_import_records USING btree (import_id);

CREATE INDEX idx_payroll_records_member_id ON public.payroll_import_records USING btree (member_id);

CREATE INDEX idx_payroll_records_unallocated ON public.payroll_import_records USING btree (unallocated_amount);

CREATE INDEX idx_refund_requests_import_record ON public.deduction_refund_requests USING btree (payroll_import_record_id);

CREATE INDEX idx_refund_requests_member ON public.deduction_refund_requests USING btree (member_id);

CREATE INDEX idx_refund_requests_status ON public.deduction_refund_requests USING btree (status);

CREATE INDEX idx_savings_transactions_member_id ON public.savings_transactions USING btree (member_id);

CREATE UNIQUE INDEX payroll_imports_period_type_unique ON public.payroll_imports USING btree (payroll_period, import_type);

CREATE UNIQUE INDEX savings_transactions_payroll_record_unique ON public.savings_transactions USING btree (payroll_import_record_id)
  WHERE (payroll_import_record_id IS NOT NULL);

CREATE TRIGGER audit_commodity_repayments_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.commodity_repayments
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER update_commodity_status_after_repayment
  AFTER INSERT OR DELETE OR UPDATE ON public.commodity_repayments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_repayment_status();

CREATE TRIGGER audit_commodity_requests_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.commodity_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER prevent_multiple_active_commodity_requests
  BEFORE INSERT OR UPDATE OF member_id, status ON public.commodity_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_single_active_commodity_request();

CREATE TRIGGER audit_deduction_refund_requests_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.deduction_refund_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER audit_loan_repayments_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.loan_repayments
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER update_loan_status_after_repayment
  AFTER INSERT OR DELETE OR UPDATE ON public.loan_repayments
  FOR EACH ROW
  EXECUTE FUNCTION public.update_repayment_status();

CREATE TRIGGER audit_loan_requests_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.loan_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER prevent_multiple_active_loan_requests
  BEFORE INSERT OR UPDATE OF member_id, status, loan_id ON public.loan_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_single_active_loan_request();

CREATE TRIGGER audit_loans_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.loans
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER audit_members_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.members
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER audit_notifications_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER audit_payroll_deduction_allocations_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.payroll_deduction_allocations
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER audit_payroll_import_records_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.payroll_import_records
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER set_initial_unallocated_amount
  BEFORE INSERT ON public.payroll_import_records
  FOR EACH ROW
  EXECUTE FUNCTION public.initialize_unallocated_amount();

CREATE TRIGGER audit_payroll_imports_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.payroll_imports
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER audit_profiles_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE TRIGGER audit_savings_transactions_changes
  AFTER INSERT OR DELETE OR UPDATE ON public.savings_transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.log_database_changes();

CREATE POLICY "Admins can view audit logs" ON "public"."audit_logs"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can add commodities" ON "public"."commodities"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can update commodities" ON "public"."commodities"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Users can view available commodities" ON "public"."commodities"
  FOR SELECT
  TO "authenticated"
  USING (((is_available = true) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text))))));

CREATE POLICY "Users can view their own commodity repayments" ON "public"."commodity_repayments"
  FOR SELECT
  TO "authenticated"
  USING (((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))) OR (EXISTS ( SELECT 1
   FROM (public.commodity_requests
     JOIN public.profiles ON ((profiles.member_id = commodity_requests.member_id)))
  WHERE ((commodity_requests.id = commodity_repayments.commodity_request_id) AND (profiles.id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY "Admins can create commodity requests" ON "public"."commodity_requests"
  FOR INSERT
  TO "authenticated"
  WITH
    CHECK
    (((status = 'pending'::text) AND (approved_quantity IS NULL) AND (approved_unit_price IS NULL) AND (total_cost IS NULL) AND (repayment_months IS NULL) AND (approved_by IS NULL)
    AND (approved_at IS NULL) AND (issued_by IS NULL) AND (issued_at IS NULL) AND (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text)))) AND (EXISTS ( SELECT 1
   FROM public.members
  WHERE (members.id = commodity_requests.member_id))) AND ((commodity_id IS NULL) OR (EXISTS ( SELECT 1
   FROM public.commodities
  WHERE ((commodities.id = commodity_requests.commodity_id) AND (commodities.is_available = true)))))));

CREATE POLICY "Admins can update commodity requests" ON "public"."commodity_requests"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Members can submit their own commodity requests" ON "public"."commodity_requests"
  FOR INSERT
  TO "authenticated"
  WITH
    CHECK
    (((status = 'pending'::text) AND (approved_quantity IS NULL) AND (approved_unit_price IS NULL) AND (total_cost IS NULL) AND (repayment_months IS NULL) AND (approved_by IS NULL)
    AND (approved_at IS NULL) AND (issued_by IS NULL) AND (issued_at IS NULL) AND (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'member'::text) AND (profiles.member_id = commodity_requests.member_id)))) AND (EXISTS ( SELECT 1
   FROM public.commodities
  WHERE ((commodities.id = commodity_requests.commodity_id) AND (commodities.is_available = true))))));

CREATE POLICY "Users can view their own commodity requests" ON "public"."commodity_requests"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND ((profiles.role = 'admin'::text) OR (profiles.member_id = commodity_requests.member_id))))));

CREATE POLICY "Members can view their own refund requests" ON "public"."deduction_refund_requests"
  FOR SELECT
  TO "authenticated"
  USING (((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.member_id = deduction_refund_requests.member_id)))) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text))))));

CREATE POLICY "Users can view their own loan repayments" ON "public"."loan_repayments"
  FOR SELECT
  TO "authenticated"
  USING (((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))) OR (EXISTS ( SELECT 1
   FROM (public.loans
     JOIN public.profiles ON ((profiles.member_id = loans.member_id)))
  WHERE ((loans.id = loan_repayments.loan_id) AND (profiles.id = ( SELECT auth.uid() AS uid)))))));

CREATE POLICY "Admins can create loan requests" ON "public"."loan_requests"
  FOR INSERT
  TO "authenticated"
  WITH
    CHECK
    (((status = 'pending'::text) AND (approved_amount IS NULL) AND (repayment_months IS NULL) AND (reviewed_by IS NULL) AND (reviewed_at IS NULL) AND (loan_id IS NULL) AND (EXISTS
    ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text)))) AND (EXISTS ( SELECT 1
   FROM public.members
  WHERE (members.id = loan_requests.member_id)))));

CREATE POLICY "Admins can update loan requests" ON "public"."loan_requests"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Members can submit their own loan requests" ON "public"."loan_requests"
  FOR INSERT
  TO "authenticated"
  WITH
    CHECK
    (((status = 'pending'::text) AND (approved_amount IS NULL) AND (repayment_months IS NULL) AND (reviewed_by IS NULL) AND (reviewed_at IS NULL) AND (loan_id IS NULL) AND (EXISTS
    ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'member'::text) AND (profiles.member_id = loan_requests.member_id))))));

CREATE POLICY "Users can view their own loan requests" ON "public"."loan_requests"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND ((profiles.role = 'admin'::text) OR (profiles.member_id = loan_requests.member_id))))));

CREATE POLICY "Admins can add loans" ON "public"."loans"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can update loans" ON "public"."loans"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Users can view their own loans" ON "public"."loans"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND ((profiles.role = 'admin'::text) OR (profiles.member_id = loans.member_id))))));

CREATE POLICY "Admins can add members" ON "public"."members"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can update members" ON "public"."members"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Members can view their own record and admins can view all" ON "public"."members"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND ((profiles.role = 'admin'::text) OR (profiles.member_id = members.id))))));

CREATE POLICY "Admins can add notifications" ON "public"."notifications"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Users can view their own notifications" ON "public"."notifications"
  FOR SELECT
  TO "authenticated"
  USING (((user_id = ( SELECT auth.uid() AS uid)) OR (EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text))))));

CREATE POLICY "Admins can view deduction allocations" ON "public"."payroll_deduction_allocations"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can add payroll import records" ON "public"."payroll_import_records"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can update payroll import records" ON "public"."payroll_import_records"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can view payroll import records" ON "public"."payroll_import_records"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can add payroll imports" ON "public"."payroll_imports"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can update payroll imports" ON "public"."payroll_imports"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can view payroll imports" ON "public"."payroll_imports"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Users can view their own profile" ON "public"."profiles"
  FOR SELECT
  TO "authenticated"
  USING ((id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Admins can add savings transactions" ON "public"."savings_transactions"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Admins can update savings transactions" ON "public"."savings_transactions"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND (profiles.role = 'admin'::text)))));

CREATE POLICY "Users can view their own savings transactions" ON "public"."savings_transactions"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.profiles
  WHERE ((profiles.id = ( SELECT auth.uid() AS uid)) AND ((profiles.role = 'admin'::text) OR (profiles.member_id = savings_transactions.member_id))))));

GRANT EXECUTE ON FUNCTION "public"."allocate_payroll_deduction"(uuid, text, uuid, numeric) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."allocate_payroll_deduction"(uuid, text, uuid, numeric) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."allocate_payroll_deduction"(uuid, text, uuid, numeric) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."approve_payroll_import"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."approve_payroll_import"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."approve_payroll_import"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."confirm_deduction_refund_payment"(uuid, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."confirm_deduction_refund_payment"(uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."confirm_deduction_refund_payment"(uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."confirm_savings_withdrawal_payment"(uuid, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."confirm_savings_withdrawal_payment"(uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."confirm_savings_withdrawal_payment"(uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."disburse_approved_loan"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."disburse_approved_loan"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."disburse_approved_loan"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."enforce_single_active_commodity_request"() TO PUBLIC;

REVOKE ALL ON FUNCTION "public"."enforce_single_active_commodity_request"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."enforce_single_active_commodity_request"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."enforce_single_active_loan_request"() TO PUBLIC;

REVOKE ALL ON FUNCTION "public"."enforce_single_active_loan_request"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."enforce_single_active_loan_request"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."initialize_unallocated_amount"() TO PUBLIC;

REVOKE ALL ON FUNCTION "public"."initialize_unallocated_amount"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."initialize_unallocated_amount"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."issue_commodity_request"(uuid) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."issue_commodity_request"(uuid) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."issue_commodity_request"(uuid) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."log_database_changes"() TO PUBLIC;

REVOKE ALL ON FUNCTION "public"."log_database_changes"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."log_database_changes"() TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."record_direct_commodity_repayment"(uuid, numeric, date, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."record_direct_commodity_repayment"(uuid, numeric, date, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."record_direct_commodity_repayment"(uuid, numeric, date, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."record_direct_loan_repayment"(uuid, numeric, date, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."record_direct_loan_repayment"(uuid, numeric, date, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."record_direct_loan_repayment"(uuid, numeric, date, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."review_deduction_refund"(uuid, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."review_deduction_refund"(uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."review_deduction_refund"(uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."review_savings_request"(uuid, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."review_savings_request"(uuid, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."review_savings_request"(uuid, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_payroll_import"(text, text, text, integer, integer, integer, integer, numeric, jsonb) TO PUBLIC, "authenticated";

REVOKE ALL ON FUNCTION "public"."save_payroll_import"(text, text, text, integer, integer, integer, integer, numeric, jsonb) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."save_payroll_import"(text, text, text, integer, integer, integer, integer, numeric, jsonb) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."submit_deduction_refund_request"(uuid, numeric, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."submit_deduction_refund_request"(uuid, numeric, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."submit_deduction_refund_request"(uuid, numeric, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."submit_savings_request"(text, numeric, text, text) TO "authenticated";

REVOKE ALL ON FUNCTION "public"."submit_savings_request"(text, numeric, text, text) FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."submit_savings_request"(text, numeric, text, text) TO "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_repayment_status"() TO PUBLIC;

REVOKE ALL ON FUNCTION "public"."update_repayment_status"() FROM "postgres";

GRANT EXECUTE ON FUNCTION "public"."update_repayment_status"() TO "postgres";

REVOKE ALL ON SEQUENCE "public"."membership_number_seq" FROM "authenticated";

GRANT USAGE ON SEQUENCE "public"."membership_number_seq" TO "authenticated";

REVOKE ALL ON TABLE "public"."audit_logs" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."audit_logs" TO "anon";

REVOKE ALL ON TABLE "public"."audit_logs" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."audit_logs" TO "authenticated";

REVOKE ALL ON TABLE "public"."audit_logs" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."audit_logs" TO "postgres";

REVOKE ALL ON TABLE "public"."audit_logs" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."audit_logs" TO "service_role";

REVOKE ALL ON TABLE "public"."commodities" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."commodities" TO "anon";

REVOKE ALL ON TABLE "public"."commodities" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."commodities" TO "authenticated";

REVOKE ALL ON TABLE "public"."commodities" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."commodities" TO "postgres";

REVOKE ALL ON TABLE "public"."commodities" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."commodities" TO "service_role";

REVOKE ALL ON TABLE "public"."commodity_repayments" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."commodity_repayments" TO "anon";

REVOKE ALL ON TABLE "public"."commodity_repayments" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."commodity_repayments" TO "authenticated";

REVOKE ALL ON TABLE "public"."commodity_repayments" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."commodity_repayments" TO "postgres";

REVOKE ALL ON TABLE "public"."commodity_repayments" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."commodity_repayments" TO "service_role";

REVOKE ALL ON TABLE "public"."commodity_requests" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."commodity_requests" TO "anon";

REVOKE ALL ON TABLE "public"."commodity_requests" FROM "authenticated";

GRANT INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."commodity_requests" TO "authenticated";

REVOKE ALL ON TABLE "public"."commodity_requests" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."commodity_requests" TO "postgres";

REVOKE ALL ON TABLE "public"."commodity_requests" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."commodity_requests" TO "service_role";

REVOKE ALL ON TABLE "public"."deduction_refund_requests" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."deduction_refund_requests" TO "anon";

REVOKE ALL ON TABLE "public"."deduction_refund_requests" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."deduction_refund_requests" TO "authenticated";

REVOKE ALL ON TABLE "public"."deduction_refund_requests" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."deduction_refund_requests" TO "postgres";

REVOKE ALL ON TABLE "public"."deduction_refund_requests" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."deduction_refund_requests" TO "service_role";

REVOKE ALL ON TABLE "public"."loan_repayments" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."loan_repayments" TO "anon";

REVOKE ALL ON TABLE "public"."loan_repayments" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."loan_repayments" TO "authenticated";

REVOKE ALL ON TABLE "public"."loan_repayments" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loan_repayments" TO "postgres";

REVOKE ALL ON TABLE "public"."loan_repayments" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."loan_repayments" TO "service_role";

REVOKE ALL ON TABLE "public"."loan_requests" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."loan_requests" TO "anon";

REVOKE ALL ON TABLE "public"."loan_requests" FROM "authenticated";

GRANT INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loan_requests" TO "authenticated";

REVOKE ALL ON TABLE "public"."loan_requests" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loan_requests" TO "postgres";

REVOKE ALL ON TABLE "public"."loan_requests" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."loan_requests" TO "service_role";

REVOKE ALL ON TABLE "public"."loans" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."loans" TO "anon";

REVOKE ALL ON TABLE "public"."loans" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."loans" TO "authenticated";

REVOKE ALL ON TABLE "public"."loans" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."loans" TO "postgres";

REVOKE ALL ON TABLE "public"."loans" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."loans" TO "service_role";

REVOKE ALL ON TABLE "public"."members" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."members" TO "anon";

REVOKE ALL ON TABLE "public"."members" FROM "authenticated";

GRANT INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."members" TO "authenticated";

REVOKE ALL ON TABLE "public"."members" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."members" TO "postgres";

REVOKE ALL ON TABLE "public"."members" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."members" TO "service_role";

REVOKE ALL ON TABLE "public"."notifications" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."notifications" TO "anon";

REVOKE ALL ON TABLE "public"."notifications" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."notifications" TO "authenticated";

REVOKE ALL ON TABLE "public"."notifications" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."notifications" TO "postgres";

REVOKE ALL ON TABLE "public"."notifications" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."notifications" TO "service_role";

REVOKE ALL ON TABLE "public"."payroll_deduction_allocations" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."payroll_deduction_allocations" TO "anon";

REVOKE ALL ON TABLE "public"."payroll_deduction_allocations" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."payroll_deduction_allocations" TO "authenticated";

REVOKE ALL ON TABLE "public"."payroll_deduction_allocations" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."payroll_deduction_allocations" TO "postgres";

REVOKE ALL ON TABLE "public"."payroll_deduction_allocations" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."payroll_deduction_allocations" TO "service_role";

REVOKE ALL ON TABLE "public"."payroll_import_records" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."payroll_import_records" TO "anon";

REVOKE ALL ON TABLE "public"."payroll_import_records" FROM "authenticated";

GRANT INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."payroll_import_records" TO "authenticated";

REVOKE ALL ON TABLE "public"."payroll_import_records" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."payroll_import_records" TO "postgres";

REVOKE ALL ON TABLE "public"."payroll_import_records" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."payroll_import_records" TO "service_role";

REVOKE ALL ON TABLE "public"."payroll_imports" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."payroll_imports" TO "anon";

REVOKE ALL ON TABLE "public"."payroll_imports" FROM "authenticated";

GRANT INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."payroll_imports" TO "authenticated";

REVOKE ALL ON TABLE "public"."payroll_imports" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."payroll_imports" TO "postgres";

REVOKE ALL ON TABLE "public"."payroll_imports" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."payroll_imports" TO "service_role";

REVOKE ALL ON TABLE "public"."profiles" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."profiles" TO "anon";

REVOKE ALL ON TABLE "public"."profiles" FROM "authenticated";

GRANT MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."profiles" TO "authenticated";

REVOKE ALL ON TABLE "public"."profiles" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."profiles" TO "postgres";

REVOKE ALL ON TABLE "public"."profiles" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."profiles" TO "service_role";

REVOKE ALL ON TABLE "public"."savings_transactions" FROM "anon";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."savings_transactions" TO "anon";

REVOKE ALL ON TABLE "public"."savings_transactions" FROM "authenticated";

GRANT INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE ON TABLE "public"."savings_transactions" TO "authenticated";

REVOKE ALL ON TABLE "public"."savings_transactions" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."savings_transactions" TO "postgres";

REVOKE ALL ON TABLE "public"."savings_transactions" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."savings_transactions" TO "service_role";

REVOKE ALL ON TABLE "public"."member_savings_balances" FROM "authenticated";

GRANT SELECT ON TABLE "public"."member_savings_balances" TO "authenticated";

REVOKE ALL ON TABLE "public"."member_savings_balances" FROM "postgres";

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."member_savings_balances" TO "postgres";

REVOKE ALL ON TABLE "public"."member_savings_balances" FROM "service_role";

GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLE "public"."member_savings_balances" TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT MAINTAIN, REFERENCES, TRIGGER, TRUNCATE ON TABLES TO "service_role";

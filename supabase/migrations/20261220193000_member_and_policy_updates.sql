-- 1. Ensure member email addresses are unique (case-insensitive)
CREATE UNIQUE INDEX members_email_unique_idx
ON public.members (LOWER(TRIM(email)))
WHERE email IS NOT NULL AND TRIM(email) <> '';

-- 2. Ensure Nigerian phone numbers are unique after normalisation
CREATE UNIQUE INDEX members_phone_canonical_unique_idx
ON public.members ((
    CASE
        WHEN REGEXP_REPLACE(phone_number, '[^0-9]', '', 'g') ~ '^234[0-9]{10}$'
            THEN '0' || SUBSTRING(
                REGEXP_REPLACE(phone_number, '[^0-9]', '', 'g') FROM 4
            )
        WHEN REGEXP_REPLACE(phone_number, '[^0-9]', '', 'g') ~ '^0[0-9]{10}$'
            THEN REGEXP_REPLACE(phone_number, '[^0-9]', '', 'g')
        WHEN REGEXP_REPLACE(phone_number, '[^0-9]', '', 'g') ~ '^[0-9]{10}$'
            THEN '0' || REGEXP_REPLACE(phone_number, '[^0-9]', '', 'g')
        ELSE REGEXP_REPLACE(phone_number, '[^0-9]', '', 'g')
    END
))
WHERE phone_number IS NOT NULL AND TRIM(phone_number) <> '';
-- 3. Replace the catalogue-based commodity request policy
DROP POLICY IF EXISTS
    "Members can submit their own commodity requests"
ON public.commodity_requests;

CREATE POLICY "Members can submit their own commodity requests"
ON public.commodity_requests
FOR INSERT
TO authenticated
WITH CHECK (
    status = 'pending'
    AND approved_quantity IS NULL
    AND approved_unit_price IS NULL
    AND total_cost IS NULL
    AND repayment_months IS NULL
    AND approved_by IS NULL
    AND approved_at IS NULL
    AND issued_by IS NULL
    AND issued_at IS NULL
    AND commodity_id IS NULL
    AND EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE profiles.id = (SELECT auth.uid())
          AND profiles.role = 'member'
          AND profiles.member_id = commodity_requests.member_id
    )
);

-- 4. Correct members table permissions
REVOKE ALL PRIVILEGES ON TABLE public.members FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.members TO authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.members FROM service_role;
GRANT SELECT ON TABLE public.members TO service_role;

-- 5. Correct profiles table permissions
REVOKE ALL PRIVILEGES ON TABLE public.profiles FROM authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;

REVOKE ALL PRIVILEGES ON TABLE public.profiles FROM service_role;
GRANT SELECT, INSERT ON TABLE public.profiles TO service_role;
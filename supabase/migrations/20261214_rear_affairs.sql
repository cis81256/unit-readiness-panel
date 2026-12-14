-- 留守業務管制（陸軍人事教範 第十一章第六節：家屬通知紀錄與軍保／團保／撫卹核發時程提醒）
CREATE TABLE IF NOT EXISTS public.rear_affairs_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  case_no text NOT NULL,
  roster_id uuid NULL,
  unit_id uuid NULL,
  unit_name text NOT NULL DEFAULT '',
  rank text NOT NULL DEFAULT '',
  person_name text NOT NULL,
  service_no text NOT NULL DEFAULT '',
  incident_type text NOT NULL DEFAULT 'deceased',
  incident_date timestamptz NOT NULL DEFAULT now(),
  family_contact_name text NOT NULL DEFAULT '',
  family_contact_relation text NOT NULL DEFAULT '',
  family_contact_phone text NOT NULL DEFAULT '',
  family_notified boolean NOT NULL DEFAULT false,
  first_notified_at timestamptz NULL,
  notification_logs jsonb NOT NULL DEFAULT '[]'::jsonb,
  reserve_office_name text NOT NULL DEFAULT '',
  mil_insurance_status text NOT NULL DEFAULT 'pending',
  mil_insurance_due date NULL,
  mil_insurance_paid_at date NULL,
  group_insurance_status text NOT NULL DEFAULT 'pending',
  group_insurance_due date NULL,
  group_insurance_paid_at date NULL,
  pension_status text NOT NULL DEFAULT 'pending',
  pension_due date NULL,
  pension_paid_at date NULL,
  salary_allotment_done boolean NOT NULL DEFAULT false,
  belongings_returned boolean NOT NULL DEFAULT false,
  shrine_or_cemetery_note text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  recorded_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_rear_affairs_unit_id ON public.rear_affairs_cases(unit_id);
CREATE INDEX IF NOT EXISTS idx_rear_affairs_incident_date ON public.rear_affairs_cases(incident_date DESC);

ALTER TABLE public.rear_affairs_cases ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rear_affairs_cases' AND policyname = 'rear_affairs_cases_select_s1'
  ) THEN
    CREATE POLICY "rear_affairs_cases_select_s1" ON public.rear_affairs_cases FOR SELECT TO authenticated USING (
      EXISTS (
        SELECT 1 FROM public.user_profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = true
          AND (p.role = 'admin' OR p.can_view_s1_ops = true)
      )
    );
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rear_affairs_cases' AND policyname = 'rear_affairs_cases_write_s1'
  ) THEN
    CREATE POLICY "rear_affairs_cases_write_s1" ON public.rear_affairs_cases FOR ALL TO authenticated USING (
      EXISTS (
        SELECT 1 FROM public.user_profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = true
          AND (p.role = 'admin' OR p.can_edit_s1_ops = true)
      )
    ) WITH CHECK (
      EXISTS (
        SELECT 1 FROM public.user_profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_active = true
          AND (p.role = 'admin' OR p.can_edit_s1_ops = true)
      )
    );
  END IF;
END $$;

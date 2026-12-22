-- Supervisors, shift Battalion Chiefs, and mentors can read crew Document Training
-- attendance so YTD hours show on the supervisor dashboard and personnel files.

drop policy if exists "training_session_attendees_select" on public.training_session_attendees;
create policy "training_session_attendees_select"
  on public.training_session_attendees for select
  to authenticated
  using (
    public.has_capability('document_training')
    or profile_id = auth.uid()
    or public.is_supervisor_of(training_session_attendees.profile_id)
    or public.is_mentor_of(training_session_attendees.profile_id)
  );

drop policy if exists "training_sessions_select" on public.training_sessions;
create policy "training_sessions_select"
  on public.training_sessions for select
  to authenticated
  using (
    public.has_capability('document_training')
    or exists (
      select 1
      from public.training_session_attendees a
      where a.session_id = training_sessions.id
        and (
          a.profile_id = auth.uid()
          or public.is_supervisor_of(a.profile_id)
          or public.is_mentor_of(a.profile_id)
        )
    )
  );

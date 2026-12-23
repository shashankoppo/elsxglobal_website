-- Pending invitees must see the room they were invited to, including when
-- user_id is still null and only the email is known. Documents stay gated
-- until the invite is accepted.

DROP POLICY IF EXISTS deal_rooms_participant_select ON public.deal_rooms;
CREATE POLICY deal_rooms_participant_select ON public.deal_rooms
  FOR SELECT TO authenticated
  USING (
    owner_user_id = auth.uid()
    OR id IN (
      SELECT room_id FROM public.deal_room_participants
      WHERE invite_status IN ('pending', 'accepted')
        AND (
          user_id = auth.uid()
          OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        )
    )
  );

DROP POLICY IF EXISTS deal_room_participants_select ON public.deal_room_participants;
CREATE POLICY deal_room_participants_select ON public.deal_room_participants
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    OR room_id IN (SELECT id FROM public.deal_rooms WHERE owner_user_id = auth.uid())
  );

NOTIFY pgrst, 'reload schema';

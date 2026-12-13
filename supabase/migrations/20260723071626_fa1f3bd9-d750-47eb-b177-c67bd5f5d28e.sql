
ALTER TABLE public.friendships DROP CONSTRAINT IF EXISTS friendships_no_self;
ALTER TABLE public.friendships ADD CONSTRAINT friendships_no_self CHECK (requester_id <> addressee_id);

DROP POLICY IF EXISTS "Requester can create friendship" ON public.friendships;
CREATE POLICY "Requester can create friendship" ON public.friendships
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = requester_id AND requester_id <> addressee_id AND status = 'pending');

DROP POLICY IF EXISTS "Addressee can respond to friendship" ON public.friendships;
CREATE POLICY "Addressee can respond to friendship" ON public.friendships
  FOR UPDATE TO authenticated
  USING (auth.uid() = addressee_id)
  WITH CHECK (auth.uid() = addressee_id AND status IN ('accepted','blocked'));

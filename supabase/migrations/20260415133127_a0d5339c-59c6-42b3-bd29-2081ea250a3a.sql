
ALTER TABLE public.profiles ADD COLUMN username text;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS address;
CREATE UNIQUE INDEX idx_profiles_username ON public.profiles (username) WHERE username IS NOT NULL;

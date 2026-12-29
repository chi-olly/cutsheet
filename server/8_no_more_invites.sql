-- Anyone can join with their email now. To let someone run Cutsheet, add them by hand:
-- insert into private.admins select id from auth.users where email = '...';
drop function public.make_invite(int);
drop function public.claim_invite(text);
drop function public.release_invite(text);
drop function public.make_admin(uuid);
drop table private.invites;

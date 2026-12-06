-- Võro (vro) as an app language (Dec 6). The app shows Võro on top of Estonian,
-- so server texts (vacation notifications) use Estonian for Võro speakers.
alter table profiles drop constraint if exists profiles_lang_check;
alter table profiles add constraint profiles_lang_check check (lang in ('fi','et','vro','en','ru'));

create or replace function vac_text(lang text, k text) returns text
language sql immutable as $$
  select case case when lang = 'vro' then 'et' else coalesce(lang, 'fi') end
    when 'et' then case k when 'new' then 'Uus puhkuse taotlus' when 'approved' then 'Puhkus kinnitatud' when 'rejected' then 'Puhkust ei kinnitatud'
                          when 'cancelled' then 'Puhkus tühistatud' when 'soon' then 'Puhkus algab' when 'today' then 'täna' when 'in' then '%s päeva pärast' end
    when 'en' then case k when 'new' then 'New vacation application' when 'approved' then 'Vacation approved' when 'rejected' then 'Vacation not approved'
                          when 'cancelled' then 'Vacation cancelled' when 'soon' then 'Vacation starts' when 'today' then 'today' when 'in' then 'in %s days' end
    when 'ru' then case k when 'new' then 'Новое заявление на отпуск' when 'approved' then 'Отпуск одобрен' when 'rejected' then 'Отпуск не одобрен'
                          when 'cancelled' then 'Отпуск отменён' when 'soon' then 'Отпуск начинается' when 'today' then 'сегодня' when 'in' then 'через %s дн.' end
    else case k when 'new' then 'Uusi lomahakemus' when 'approved' then 'Loma hyväksytty' when 'rejected' then 'Lomaa ei hyväksytty'
                when 'cancelled' then 'Loma peruttu' when 'soon' then 'Loma alkaa' when 'today' then 'tänään' when 'in' then '%s päivän päästä' end
  end
$$;

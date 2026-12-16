CREATE TABLE site_settings (
  id          INTEGER PRIMARY KEY CHECK (id = 1),
  prompt      TEXT NOT NULL CHECK (length(prompt) <= 80),
  share_title TEXT NOT NULL CHECK (length(share_title) <= 80)
);

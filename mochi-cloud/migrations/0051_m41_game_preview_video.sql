-- M41: Add preview_video_url column to games for creator-uploaded game trailers (MP4/WebM)
ALTER TABLE games ADD COLUMN preview_video_url TEXT;

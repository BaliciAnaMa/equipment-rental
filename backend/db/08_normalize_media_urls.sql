-- Normalizare URL-uri imagini MinIO spre calea relativă rutată prin Nginx (/rentcam-media/...)
UPDATE `echipamente`
SET `imagine_url` = REPLACE(REPLACE(REPLACE(`imagine_url`, 'http://localhost:9000/rentcam-media/', '/rentcam-media/'), 'http://127.0.0.1:9000/rentcam-media/', '/rentcam-media/'), 'http://minio:9000/rentcam-media/', '/rentcam-media/')
WHERE `imagine_url` LIKE 'http://localhost:9000/%'
   OR `imagine_url` LIKE 'http://127.0.0.1:9000/%'
   OR `imagine_url` LIKE 'http://minio:9000/%';

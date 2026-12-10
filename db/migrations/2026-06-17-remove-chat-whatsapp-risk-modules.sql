-- Safely drop tables for Chat and WhatsApp Reminder modules
DROP TABLE IF EXISTS load_whatsapp_reminders CASCADE;
DROP TABLE IF EXISTS chat_reads CASCADE;
DROP TABLE IF EXISTS chat_messages CASCADE;
DROP TABLE IF EXISTS chat_channels CASCADE;

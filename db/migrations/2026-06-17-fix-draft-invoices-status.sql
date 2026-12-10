-- Fix historical invoices that have a submission target but are stuck in 'Draft' status
UPDATE invoices
SET status = 'Submitted'
WHERE status = 'Draft' AND submission_target IS NOT NULL;

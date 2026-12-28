
CREATE OR REPLACE FUNCTION dayflow_alert() RETURNS trigger LANGUAGE plpgsql AS $alert$
DECLARE
 target integer;
 topic text;
 caption text;
 dest text;
BEGIN
 CASE TG_TABLE_NAME
 WHEN 'messages' THEN
  IF TG_OP='UPDATE' THEN
   IF NEW.status='read' OR NEW.is_deleted THEN
    UPDATE inbox_items SET seen=coalesce(seen,now()) WHERE owner=NEW.receiver_id AND unique_key='dm:'||NEW.id;
   END IF;
   RETURN NEW;
  END IF;
  INSERT INTO inbox_items(owner,category,title,link,unique_key)
   SELECT NEW.receiver_id,'Chat','Message from '||fullname,'/chat?userId='||NEW.sender_id,'dm:'||NEW.id FROM users WHERE id=NEW.sender_id;
  RETURN NEW;
 WHEN 'appreciations' THEN
  target:=NEW.recipient_id; topic:='Recognition'; caption:='You received recognition: '||NEW.title; dest:='/appreciation/'||NEW.id;
 WHEN 'tasks' THEN
  topic:='Tasks'; dest:='/dashboard?task='||NEW.id;
  IF TG_OP='INSERT' OR NEW.assigned_to IS DISTINCT FROM OLD.assigned_to THEN
   target:=NEW.assigned_to; caption:='Assigned to you: '||NEW.title;
  ELSIF NEW.status='completed' AND NEW.status IS DISTINCT FROM OLD.status THEN
   target:=NEW.created_by; caption:='Completed: '||NEW.title;
  ELSIF OLD.due_date IS DISTINCT FROM NEW.due_date THEN
   target:=NEW.assigned_to; caption:='Deadline changed: '||NEW.title;
  END IF;
 WHEN 'personnel_documents' THEN
  IF NEW.kind='Payslip' THEN
   target:=NEW.owner; topic:='Payroll'; caption:='Your payslip is ready · '||NEW.period; dest:='/hr?tab=Payroll&period='||NEW.period;
  END IF;
 WHEN 'hr_requests' THEN
  topic:='HR'; dest:='/hr?tab='||CASE WHEN NEW.kind='Correction' THEN 'Attendance' ELSE 'Leave' END||'&period='||to_char(NEW.starts,'YYYY-MM');
  IF TG_OP='INSERT' THEN
   INSERT INTO inbox_items(owner,category,title,link)
    SELECT u.id,topic,p.fullname||' submitted a '||lower(NEW.kind)||' request',dest FROM users u JOIN users p ON p.id=NEW.owner
    WHERE (u.role='Admin' OR u.id=p.manager_id) AND u.id<>p.id AND upper(u.status)='ACTIVE';
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
   target:=NEW.owner; caption:=NEW.kind||' request · '||NEW.status;
  END IF;
 WHEN 'hr_reviews' THEN
  topic:='HR'; dest:='/hr?tab=Reviews';
  IF TG_OP='INSERT' THEN target:=NEW.owner; caption:='New goals · '||NEW.cycle;
  ELSIF NEW.rating IS DISTINCT FROM OLD.rating THEN target:=NEW.owner; caption:='Review published · '||NEW.cycle;
  ELSE target:=NEW.reviewer; caption:=CASE WHEN NEW.acknowledged IS NULL THEN 'Self-assessment updated · ' ELSE 'Review acknowledged · ' END||NEW.cycle;
  END IF;
 END CASE;
 INSERT INTO inbox_items(owner,category,title,link)
 SELECT id,topic,caption,dest FROM users WHERE id=target AND caption IS NOT NULL;
 RETURN NEW;
END $alert$;
CREATE OR REPLACE TRIGGER notify_messages AFTER INSERT OR UPDATE ON messages FOR EACH ROW EXECUTE FUNCTION dayflow_alert();
CREATE OR REPLACE TRIGGER notify_praise AFTER INSERT ON appreciations FOR EACH ROW EXECUTE FUNCTION dayflow_alert();
CREATE OR REPLACE TRIGGER notify_tasks AFTER INSERT OR UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION dayflow_alert();
CREATE OR REPLACE TRIGGER notify_files AFTER INSERT ON personnel_documents FOR EACH ROW EXECUTE FUNCTION dayflow_alert();
CREATE OR REPLACE TRIGGER notify_requests AFTER INSERT OR UPDATE ON hr_requests FOR EACH ROW EXECUTE FUNCTION dayflow_alert();
CREATE OR REPLACE TRIGGER notify_reviews AFTER INSERT OR UPDATE ON hr_reviews FOR EACH ROW EXECUTE FUNCTION dayflow_alert();

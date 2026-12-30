CREATE TABLE IF NOT EXISTS dayflow_identity (singleton boolean PRIMARY KEY CHECK(singleton), org text NOT NULL);
CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      employee_id VARCHAR(50) DEFAULT '',
      fullname VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      designation VARCHAR(100) DEFAULT '',
      job_title VARCHAR(100) DEFAULT '',
      department VARCHAR(100) DEFAULT '',
      phone VARCHAR(50) DEFAULT '',
      date_of_joining DATE,
      status VARCHAR(20) DEFAULT 'ACTIVE',
      role VARCHAR(20) DEFAULT 'Employee',
      profile_picture TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
ALTER TABLE users ADD COLUMN IF NOT EXISTS employee_id VARCHAR(50) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS designation VARCHAR(100) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title VARCHAR(100) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(100) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS date_of_joining DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'ACTIVE';
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'Employee';
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_picture TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_activity TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS location_city VARCHAR(255) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS location_country VARCHAR(255) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS points INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS country VARCHAR(100) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(20) DEFAULT 'Not Specified';
ALTER TABLE users ADD COLUMN IF NOT EXISTS resigned_at TIMESTAMP;
CREATE TABLE IF NOT EXISTS archived_users (
        id SERIAL PRIMARY KEY,
        original_id INTEGER,
        data JSONB,
        resignation_reason TEXT,
        resigned_at TIMESTAMP,
        archived_by INTEGER,
        archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
CREATE TABLE IF NOT EXISTS jobs (
        id SERIAL PRIMARY KEY,
        title VARCHAR(100),
        location VARCHAR(100),
        experience VARCHAR(50),
        salary VARCHAR(50),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
CREATE TABLE IF NOT EXISTS applications (
        id SERIAL PRIMARY KEY,
        job_id INT REFERENCES jobs(id) ON DELETE CASCADE,
        name VARCHAR(100),
        email VARCHAR(100),
        resume TEXT,
        status VARCHAR(20) DEFAULT 'APPLIED',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
CREATE TABLE IF NOT EXISTS interviews (
        id SERIAL PRIMARY KEY,
        application_id INT REFERENCES applications(id),
        interview_date DATE,
        interview_time TIME,
        interviewer VARCHAR(100),
        mode VARCHAR(20)
      );
CREATE TABLE IF NOT EXISTS offer_letters (
        id SERIAL PRIMARY KEY,
        application_id INT REFERENCES applications(id),
        position VARCHAR(100),
        ctc VARCHAR(50),
        joining_date DATE,
        status VARCHAR(20) DEFAULT 'PENDING'
      );
CREATE TABLE IF NOT EXISTS courses (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        type VARCHAR(50) NOT NULL,
        content_url TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );
CREATE TABLE IF NOT EXISTS course_assignments (
        id SERIAL PRIMARY KEY,
        course_id INT REFERENCES users(id),
        employee_id INT REFERENCES users(id),
        completed BOOLEAN DEFAULT FALSE,
        completed_at TIMESTAMP,
        due_date DATE
      );
CREATE TABLE IF NOT EXISTS skill_matrix (
        id SERIAL PRIMARY KEY,
        employee_id INT REFERENCES users(id),
        skill_name VARCHAR(100) NOT NULL,
        proficiency_level VARCHAR(50),
        updated_at TIMESTAMP DEFAULT NOW()
      );
CREATE TABLE IF NOT EXISTS certifications (
        id SERIAL PRIMARY KEY,
        employee_id INT REFERENCES users(id),
        course_id INT REFERENCES courses(id),
        certificate_url TEXT,
        issue_date DATE DEFAULT CURRENT_DATE,
        expiry_date DATE,
        renewal_reminder_sent BOOLEAN DEFAULT FALSE
      );
CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      employee_id VARCHAR(50) DEFAULT '',
      fullname VARCHAR(255) NOT NULL,
      email VARCHAR(255) UNIQUE NOT NULL,
      password VARCHAR(255) NOT NULL,
      designation VARCHAR(100) DEFAULT '',
      job_title VARCHAR(100) DEFAULT '',
      department VARCHAR(100) DEFAULT '',
      phone VARCHAR(50) DEFAULT '',
      date_of_joining DATE,
      status VARCHAR(20) DEFAULT 'ACTIVE',
      role VARCHAR(20) DEFAULT 'Employee',
      profile_picture TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
ALTER TABLE users ADD COLUMN IF NOT EXISTS employee_id VARCHAR(50) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS designation VARCHAR(100) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS job_title VARCHAR(100) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(100) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(50) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS date_of_joining DATE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'ACTIVE';
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'Employee';
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_picture TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_activity TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS location_city VARCHAR(255) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS location_country VARCHAR(255) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS points INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS country VARCHAR(100) DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS gender VARCHAR(20) DEFAULT 'Not Specified';
ALTER TABLE users ADD COLUMN IF NOT EXISTS resigned_at TIMESTAMP;
CREATE TABLE IF NOT EXISTS archived_users (
        id SERIAL PRIMARY KEY,
        original_id INTEGER,
        data JSONB,
        resignation_reason TEXT,
        resigned_at TIMESTAMP,
        archived_by INTEGER,
        archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
CREATE TABLE IF NOT EXISTS blacklisted_tokens (
        id SERIAL PRIMARY KEY,
        token TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS appreciations (
      id SERIAL PRIMARY KEY,
      sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recipient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title VARCHAR(255) NOT NULL,
      category VARCHAR(100) NOT NULL,
      message TEXT NOT NULL,
      emoji VARCHAR(10) DEFAULT '🎉',
      points INTEGER DEFAULT 0,
      source VARCHAR(50) DEFAULT 'feed',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
ALTER TABLE appreciations ADD COLUMN IF NOT EXISTS source VARCHAR(50) DEFAULT 'feed';
CREATE TABLE IF NOT EXISTS appreciation_likes (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      appreciation_id INTEGER NOT NULL REFERENCES appreciations(id) ON DELETE CASCADE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, appreciation_id)
    );
CREATE TABLE IF NOT EXISTS appreciation_comments (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      appreciation_id INTEGER NOT NULL REFERENCES appreciations(id) ON DELETE CASCADE,
      comment TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS employee_of_month (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      description TEXT NOT NULL,
      month VARCHAR(50) NOT NULL,
      is_current BOOLEAN DEFAULT true,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS employee_of_month_team (
      id SERIAL PRIMARY KEY,
      employee_of_month_id INTEGER NOT NULL REFERENCES employee_of_month(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role VARCHAR(100) NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS jobs (
      id SERIAL PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      location VARCHAR(255) NOT NULL,
      experience VARCHAR(100) NOT NULL,
      salary VARCHAR(100) NOT NULL,
      description TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS views INTEGER DEFAULT 0;
CREATE TABLE IF NOT EXISTS applications (
      id SERIAL PRIMARY KEY,
      job_id INTEGER REFERENCES jobs(id) ON DELETE CASCADE,
      name VARCHAR(255) NOT NULL,
      email VARCHAR(255) NOT NULL,
      resume TEXT,
      status VARCHAR(50) DEFAULT 'APPLIED',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS interviews (
      id SERIAL PRIMARY KEY,
      application_id INTEGER REFERENCES applications(id) ON DELETE CASCADE,
      candidate_name VARCHAR(255) NOT NULL,
      date TIMESTAMP NOT NULL,
      interviewer VARCHAR(255) NOT NULL,
      type VARCHAR(50) NOT NULL,
      status VARCHAR(50) DEFAULT 'SCHEDULED',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS offers (
      id SERIAL PRIMARY KEY,
      application_id INTEGER REFERENCES applications(id) ON DELETE CASCADE,
      candidate_name VARCHAR(255) NOT NULL,
      position VARCHAR(255) NOT NULL,
      salary VARCHAR(100) NOT NULL,
      status VARCHAR(50) DEFAULT 'PENDING',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        sender_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        receiver_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        message TEXT NOT NULL,
        status VARCHAR(20) DEFAULT 'sent',
        is_edited BOOLEAN DEFAULT FALSE,
        is_deleted BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
    );
ALTER TABLE messages ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'sent';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_edited BOOLEAN DEFAULT FALSE;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS meetings (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        meeting_date DATE,
        start_time TIME,
        end_time TIME,
        created_by INTEGER,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS meeting_date DATE;
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS start_time TIME;
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS end_time TIME;
ALTER TABLE meetings ADD COLUMN IF NOT EXISTS created_by INTEGER;
CREATE TABLE IF NOT EXISTS tasks (
      id SERIAL PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      assigned_to INTEGER,
      created_by INTEGER,
      status VARCHAR(20) DEFAULT 'pending',
      percent_completed INTEGER DEFAULT 0,
      due_date DATE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS percent_completed INTEGER DEFAULT 0;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS certified_by INTEGER;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS certified_at TIMESTAMP;
ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_id INTEGER REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS dashboard JSONB NOT NULL DEFAULT '{}';
    CREATE INDEX IF NOT EXISTS users_manager ON users(manager_id);
    CREATE INDEX IF NOT EXISTS assigned_work ON tasks(assigned_to,status,due_date);
    CREATE INDEX IF NOT EXISTS revoked_sessions ON blacklisted_tokens(token);
    CREATE TABLE IF NOT EXISTS audit_events (
      id BIGSERIAL PRIMARY KEY, actor INTEGER, action TEXT NOT NULL,
      subject INTEGER, details JSONB NOT NULL DEFAULT '{}', occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS private_files (
      owner INTEGER REFERENCES users(id) ON DELETE CASCADE, filename TEXT NOT NULL,
      content BYTEA NOT NULL, created_at TIMESTAMPTZ DEFAULT NOW(), deleted_at TIMESTAMPTZ,
      PRIMARY KEY(owner,filename)
    );
    CREATE TABLE IF NOT EXISTS account_links(
      owner INTEGER REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL, digest TEXT UNIQUE NOT NULL, expires_at TIMESTAMPTZ NOT NULL,
      PRIMARY KEY (owner,purpose)
    );
    CREATE TABLE IF NOT EXISTS personal_planners (
      owner INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      version INTEGER NOT NULL, items JSONB NOT NULL
    );
CREATE TABLE IF NOT EXISTS points_transactions (
      id SERIAL PRIMARY KEY,
      admin_id INTEGER REFERENCES users(id),
      user_id INTEGER NOT NULL REFERENCES users(id),
      amount INTEGER NOT NULL,
      reason TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS redemption_items (
      id SERIAL PRIMARY KEY,
      title VARCHAR(255) NOT NULL,
      description TEXT,
      cost INTEGER NOT NULL,
      inventory INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS redemptions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      item_id INTEGER NOT NULL REFERENCES redemption_items(id),
      cost INTEGER NOT NULL,
      status VARCHAR(50) DEFAULT 'completed',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS promotions (
      id SERIAL PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES users(id),
      created_by INTEGER NOT NULL REFERENCES users(id),
      new_role VARCHAR(255),
      new_salary VARCHAR(255),
      reason TEXT,
      status VARCHAR(50) DEFAULT 'published',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
CREATE TABLE IF NOT EXISTS promotion_applications (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id),
      promotion_id INTEGER NOT NULL REFERENCES promotions(id),
      cover_letter TEXT,
      status VARCHAR(50) DEFAULT 'pending',
      decided_by INTEGER REFERENCES users(id),
      decided_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
ALTER TABLE promotion_applications ADD COLUMN IF NOT EXISTS decided_by INTEGER REFERENCES users(id);
ALTER TABLE promotion_applications ADD COLUMN IF NOT EXISTS decided_at TIMESTAMP NULL;
CREATE TABLE IF NOT EXISTS events (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        event_date DATE NOT NULL,
        start_time TIME NOT NULL,
        end_time TIME NOT NULL,
        location VARCHAR(255),
        event_type VARCHAR(100) DEFAULT 'General',
        status VARCHAR(50) DEFAULT 'Upcoming',
        max_attendees INTEGER,
        created_by INTEGER REFERENCES users(id),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
ALTER TABLE events ADD COLUMN IF NOT EXISTS event_date DATE;
ALTER TABLE events ADD COLUMN IF NOT EXISTS start_time TIME;
ALTER TABLE events ADD COLUMN IF NOT EXISTS end_time TIME;
ALTER TABLE events ADD COLUMN IF NOT EXISTS event_type VARCHAR(100) DEFAULT 'General';
ALTER TABLE events ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'Upcoming';
ALTER TABLE events ADD COLUMN IF NOT EXISTS max_attendees INTEGER;
ALTER TABLE events ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id);
CREATE TABLE IF NOT EXISTS event_attendees (
        id SERIAL PRIMARY KEY,
        event_id INTEGER REFERENCES events(id) ON DELETE CASCADE,
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        rsvp_status VARCHAR(50) DEFAULT 'Pending',
        registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(event_id, user_id)
      );
CREATE TABLE IF NOT EXISTS dashboard_stats (
      id SERIAL PRIMARY KEY,
      month VARCHAR(20) NOT NULL,
      year INTEGER DEFAULT 2025,
      hires INTEGER DEFAULT 0,
      attrition INTEGER DEFAULT 0,
      job_views INTEGER DEFAULT 0,
      job_applied INTEGER DEFAULT 0,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
-- Workspace onboarding
CREATE TABLE IF NOT EXISTS organization_setup (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 departments text[] NOT NULL, titles text[] NOT NULL, currency text NOT NULL
);
CREATE TABLE IF NOT EXISTS member_setup (
 owner integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 leave_days numeric(6,1), acknowledged boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS day_attendance (
 owner integer REFERENCES users(id) ON DELETE CASCADE, workday date NOT NULL,
 arrival timestamptz NOT NULL DEFAULT now(), departure timestamptz, PRIMARY KEY(owner,workday)
);
CREATE TABLE IF NOT EXISTS personnel_documents (
 id serial PRIMARY KEY, owner integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 kind text NOT NULL, period text NOT NULL, amount numeric(14,2), currency text,
 content bytea NOT NULL, uploaded timestamptz NOT NULL DEFAULT now(), UNIQUE(owner,kind,period)
);

CREATE TABLE IF NOT EXISTS hr_requests (
 id serial PRIMARY KEY, owner integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 kind text NOT NULL, starts date NOT NULL, ends date NOT NULL, days integer NOT NULL,
 arrival timestamptz, departure timestamptz, reason text NOT NULL,
 status text NOT NULL DEFAULT 'Pending', reviewer integer, response text, decided timestamptz,
 created timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hr_request_dates ON hr_requests(owner,starts,ends);
CREATE TABLE IF NOT EXISTS hr_reviews (
 id serial PRIMARY KEY, owner integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 cycle text NOT NULL, goals text NOT NULL, progress integer DEFAULT 0,
 reflection text, rating integer, feedback text, reviewer integer, acknowledged timestamptz,
 UNIQUE(owner,cycle)
);
CREATE TABLE IF NOT EXISTS hr_rates (
 owner integer REFERENCES users(id) ON DELETE CASCADE,
 currency text NOT NULL, salary numeric(12,2) NOT NULL, allowance numeric(12,2) NOT NULL,
 deduction numeric(12,2) NOT NULL, effective text NOT NULL, PRIMARY KEY(owner,effective)
);
CREATE TABLE IF NOT EXISTS hr_payroll (
 owner integer REFERENCES users(id) ON DELETE CASCADE, period text NOT NULL,
 breakdown jsonb NOT NULL, issued_by integer NOT NULL, issued_at timestamptz DEFAULT now(),
 PRIMARY KEY(owner,period)
);

CREATE TABLE IF NOT EXISTS inbox_items (
 id serial PRIMARY KEY, owner integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 category text NOT NULL, title text NOT NULL, link text NOT NULL, unique_key text,
 created timestamptz NOT NULL DEFAULT now(), seen timestamptz, archived boolean DEFAULT false,
 UNIQUE(owner,unique_key)
);
CREATE INDEX IF NOT EXISTS inbox_recent ON inbox_items(owner,id DESC);
CREATE TABLE IF NOT EXISTS team_notices (
 id serial PRIMARY KEY, author integer REFERENCES users(id) ON DELETE SET NULL,
 title text NOT NULL, body text NOT NULL, pinned boolean DEFAULT false, created timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS team_rooms (
 id serial PRIMARY KEY, name text NOT NULL, creator integer REFERENCES users(id) ON DELETE SET NULL,
 members integer[] NOT NULL, created timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS team_posts (
 id serial PRIMARY KEY, room integer NOT NULL REFERENCES team_rooms(id) ON DELETE CASCADE,
 author integer REFERENCES users(id) ON DELETE SET NULL, body text NOT NULL,
 reply integer, created timestamptz DEFAULT now(), edited timestamptz, removed boolean DEFAULT false
);
CREATE INDEX IF NOT EXISTS room_recent ON team_posts(room,id DESC);
CREATE TABLE IF NOT EXISTS team_reactions (
 post integer REFERENCES team_posts(id) ON DELETE CASCADE, owner integer REFERENCES users(id) ON DELETE CASCADE,
 reaction text NOT NULL, PRIMARY KEY(post,owner)
);
CREATE TABLE IF NOT EXISTS personal_reminders (
 id serial PRIMARY KEY, owner integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 title text NOT NULL, due timestamptz NOT NULL, sent boolean DEFAULT false
);
CREATE TABLE IF NOT EXISTS alert_preferences (
 owner integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, zone text NOT NULL DEFAULT 'UTC',
 muted boolean NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS workspace_brand (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 palette text NOT NULL, logo text NOT NULL, tagline text NOT NULL, answers jsonb NOT NULL DEFAULT '[]'
);

-- Recruitment. Older openings remain private until deliberately published.
CREATE TABLE IF NOT EXISTS jobs (
 id serial PRIMARY KEY,title varchar(100),location varchar(100),experience varchar(50),
 salary varchar(50),created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS views integer DEFAULT 0;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS visibility text NOT NULL DEFAULT 'Internal';
CREATE TABLE IF NOT EXISTS applications (
 id serial PRIMARY KEY,job_id integer REFERENCES jobs(id) ON DELETE CASCADE,
 name varchar(100),email varchar(100),resume text,status varchar(20) DEFAULT 'APPLIED',
 created_at timestamp DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE applications ADD COLUMN IF NOT EXISTS hiring jsonb NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS hiring_files (
 candidate integer PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE, content bytea NOT NULL
);
CREATE INDEX IF NOT EXISTS applications_lookup ON applications(job_id,lower(email));

-- Direct conversation features. Existing messages keep their IDs and read status.
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to integer REFERENCES messages(id) ON DELETE SET NULL;
ALTER TABLE messages ADD COLUMN IF NOT EXISTS reactions jsonb NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS dm_recent ON messages(sender_id,receiver_id,id DESC);

-- Preserve the organizer's time zone for new events.
ALTER TABLE IF EXISTS events ADD COLUMN IF NOT EXISTS event_zone text;

CREATE TABLE IF NOT EXISTS video_calls (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title text NOT NULL, host integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 participants integer[] NOT NULL, starts timestamptz NOT NULL, ends timestamptz NOT NULL,
 ended timestamptz, created timestamptz NOT NULL DEFAULT now(),
 CHECK (starts<ends AND host=ANY(participants) AND cardinality(participants) BETWEEN 2 AND 6)
);
CREATE INDEX IF NOT EXISTS video_calls_upcoming ON video_calls(ends) WHERE ended IS NULL;

-- Employee exits retain employment records separately from login credentials.
CREATE TABLE IF NOT EXISTS staff_exits (
 id serial PRIMARY KEY, member integer NOT NULL REFERENCES users(id),
 kind text NOT NULL, state text NOT NULL DEFAULT 'Pending',
 submitted date NOT NULL DEFAULT current_date, last_day date NOT NULL, reason text NOT NULL,
 decision text DEFAULT '', reviewer integer, assets text DEFAULT '', handover text DEFAULT '',
 settlement jsonb, letters jsonb, closed_at timestamptz, revision integer DEFAULT 0,
 history jsonb NOT NULL DEFAULT '[]'
);
CREATE UNIQUE INDEX IF NOT EXISTS one_open_exit ON staff_exits(member) WHERE state IN ('Pending','Approved');
CREATE OR REPLACE FUNCTION guard_staff_exit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.role='Admin' AND upper(OLD.status) NOT IN ('RESIGNED','INACTIVE') AND
 (TG_OP='DELETE' OR NEW.role<>'Admin' OR upper(NEW.status) IN ('RESIGNED','INACTIVE')) THEN
  PERFORM pg_advisory_xact_lock(hashtext(TG_TABLE_SCHEMA||'.exit'));
  IF NOT EXISTS(SELECT 1 FROM users WHERE role='Admin' AND id<>OLD.id AND upper(status) NOT IN ('RESIGNED','INACTIVE')) THEN
   RAISE EXCEPTION 'Keep at least one active administrator' USING ERRCODE='P5010';
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF upper(OLD.status)='RESIGNED' AND (NEW.status IS DISTINCT FROM OLD.status OR NEW.role IS DISTINCT FROM OLD.role) THEN
  RAISE EXCEPTION 'Closed employment record' USING ERRCODE='P5011';
 END IF;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER protect_staff_exit BEFORE UPDATE OF role,status OR DELETE ON users FOR EACH ROW EXECUTE FUNCTION guard_staff_exit();

CREATE TABLE IF NOT EXISTS exit_documents (
 request integer PRIMARY KEY REFERENCES staff_exits(id),
 experience bytea, relieving bytea, destination text, verified boolean NOT NULL DEFAULT false,
 challenge text, attempts integer DEFAULT 0, requested timestamptz,
 sent timestamptz, received timestamptz
);

CREATE TABLE IF NOT EXISTS flow_rules (
 id serial PRIMARY KEY, creator integer NOT NULL, event text NOT NULL, action text NOT NULL,
 target text NOT NULL, label text NOT NULL, department text NOT NULL DEFAULT '',
 days int NOT NULL, due int NOT NULL, enabled boolean DEFAULT true, since timestamptz DEFAULT now()
);
CREATE TABLE IF NOT EXISTS flow_events (
 id bigserial PRIMARY KEY, event text NOT NULL, member integer NOT NULL, source integer NOT NULL,
 happened timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS flow_recent ON flow_events(event,happened);
CREATE TABLE IF NOT EXISTS flow_runs (
 id bigserial PRIMARY KEY, rule integer REFERENCES flow_rules ON DELETE SET NULL,
 label text NOT NULL, source text NOT NULL, member integer NOT NULL, result text NOT NULL,
 ran timestamptz DEFAULT now(), UNIQUE(rule,source)
);
CREATE OR REPLACE FUNCTION capture_flow() RETURNS trigger LANGUAGE plpgsql AS $flow$
BEGIN
 IF TG_TABLE_NAME='users' THEN
  INSERT INTO flow_events(event,member,source) VALUES('join',NEW.id,NEW.id);
 ELSIF TG_TABLE_NAME='hr_requests' THEN
  IF NEW.status='Approved' AND NEW.kind<>'Correction' AND OLD.status IS DISTINCT FROM NEW.status THEN
   INSERT INTO flow_events(event,member,source) VALUES('leave',NEW.owner,NEW.id);
  END IF;
 ELSE
  IF NEW.state='Approved' AND OLD.state IS DISTINCT FROM NEW.state THEN
   INSERT INTO flow_events(event,member,source) VALUES('exit',NEW.member,NEW.id);
  END IF;
 END IF;
 RETURN NEW;
END $flow$;
CREATE OR REPLACE TRIGGER flow_join AFTER INSERT ON users FOR EACH ROW EXECUTE FUNCTION capture_flow();
CREATE OR REPLACE TRIGGER flow_leave AFTER UPDATE OF status ON hr_requests FOR EACH ROW EXECUTE FUNCTION capture_flow();
CREATE OR REPLACE TRIGGER flow_exit AFTER UPDATE OF state ON staff_exits FOR EACH ROW EXECUTE FUNCTION capture_flow();

-- Personal development and employee voice
CREATE TABLE IF NOT EXISTS career_plans (
 owner integer PRIMARY KEY REFERENCES users(id), goal text DEFAULT '', target date,
 expertise text DEFAULT '', available boolean DEFAULT false
);
CREATE TABLE IF NOT EXISTS growth_steps (
 id serial PRIMARY KEY, owner integer NOT NULL REFERENCES users(id), skill text NOT NULL,
 milestone text NOT NULL, level integer NOT NULL CHECK(level BETWEEN 1 AND 5),
 aim integer NOT NULL CHECK(aim BETWEEN 1 AND 5), due date NOT NULL, evidence text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS growth_by_owner ON growth_steps(owner,due);
CREATE TABLE IF NOT EXISTS mentoring (
 id serial PRIMARY KEY, learner integer REFERENCES users(id), mentor integer REFERENCES users(id),
 topic text NOT NULL, state text DEFAULT 'Pending', CHECK(learner<>mentor)
);
CREATE UNIQUE INDEX IF NOT EXISTS active_mentoring ON mentoring(learner,mentor) WHERE state IN ('Pending','Accepted');
CREATE TABLE IF NOT EXISTS weekly_pulse (
 owner integer REFERENCES users(id), week date NOT NULL, mood smallint CHECK(mood BETWEEN 1 AND 5),
 load smallint CHECK(load BETWEEN 1 AND 5), satisfaction smallint CHECK(satisfaction BETWEEN 1 AND 5),
 PRIMARY KEY(owner,week)
);
CREATE TABLE IF NOT EXISTS voice_notes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), topic text NOT NULL, message text NOT NULL,
 response text DEFAULT ''
);
CREATE TABLE IF NOT EXISTS staff_concerns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter integer REFERENCES users(id),
 handler integer REFERENCES users(id), state text DEFAULT 'Open', thread jsonb NOT NULL,
 CHECK(reporter<>handler)
);

ALTER TABLE flow_rules ADD COLUMN IF NOT EXISTS config jsonb NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS workflow_mail (
 id bigserial PRIMARY KEY, run_id bigint NOT NULL REFERENCES flow_runs(id) ON DELETE CASCADE,
 recipient integer NOT NULL, body text NOT NULL, attempts int NOT NULL DEFAULT 0,
 available timestamptz DEFAULT now(), sent timestamptz, failed boolean DEFAULT false
);
CREATE INDEX IF NOT EXISTS workflow_outbox ON workflow_mail(available) WHERE sent IS NULL AND NOT failed;
CREATE TABLE IF NOT EXISTS intelligence_quota (
 owner integer NOT NULL, day date NOT NULL DEFAULT current_date, uses integer NOT NULL DEFAULT 1,
 PRIMARY KEY(owner,day)
);

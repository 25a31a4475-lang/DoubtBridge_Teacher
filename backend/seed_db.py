"""Idempotent database initializer and demo data seeder for Doubt Bridge (MySQL).

Creates the database & all 18 required tables if missing, then populates
demo accounts, subjects, realistic doubts (including high-volume pending
Mathematics doubts to demonstrate smart session scheduling alerts), answers,
conversations, sessions, registrations, attendance, feedback, and notifications.

Usage:
    python backend/seed_db.py
"""
import sys
from datetime import datetime, time, timedelta
from pathlib import Path

from sqlalchemy import create_engine, text

BACKEND_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(BACKEND_DIR))

from app.ai_service import build_similarity_key  # noqa: E402
from app.config import settings  # noqa: E402
from app.database import Base, SessionLocal, engine, now_ist  # noqa: E402
from app.models import (  # noqa: E402
    Answer,
    Conversation,
    ConversationMessage,
    Doubt,
    DoubtSession,
    Notification,
    SavedAnswer,
    SessionAttendance,
    SessionDoubt,
    SessionRegistration,
    SessionTopic,
    StudentFeedback,
    StudentProfile,
    Subject,
    TeacherProfile,
    User,
)
from app.security import hash_password  # noqa: E402
from app.session_service import check_and_notify_high_volume  # noqa: E402


def ensure_database_exists():
    tmp_engine = create_engine(settings.server_url_without_db, isolation_level="AUTOCOMMIT", future=True)
    with tmp_engine.connect() as conn:
        conn.execute(
            text(
                f"CREATE DATABASE IF NOT EXISTS `{settings.db_name}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
        )
    tmp_engine.dispose()
    Base.metadata.create_all(bind=engine)
    print(f"[OK] Verified MySQL database '{settings.db_name}' and all 18 tables.")


def seed():
    ensure_database_exists()
    db = SessionLocal()
    try:
        # 1. Subjects
        subject_defs = [
            (
                "Mathematics", "mathematics",
                "Algebra, Calculus, Trigonometry, Vectors, Matrices, Differential Equations, and Probability.",
                "#2563EB", "Calculator",
                ["Differentiation", "Integration", "Differential Equations", "Matrices & Determinants", "Trigonometry", "Probability", "Vectors & 3D Geometry", "Complex Numbers", "Sequences & Series"],
                10,
            ),
            (
                "Physics", "physics",
                "Mechanics, Thermodynamics, Electromagnetism, Optics, Waves, and Modern Physics.",
                "#0EA5E9", "Atom",
                ["Kinematics", "Laws of Motion", "Work, Energy & Power", "Rotational Motion", "Thermodynamics", "Electrostatics", "Current Electricity", "Ray Optics", "Quantum Physics"],
                10,
            ),
            (
                "Chemistry", "chemistry",
                "Physical, Organic, and Inorganic Chemistry concepts, reactions, and stoichiometry.",
                "#0284C7", "FlaskConical",
                ["Atomic Structure", "Chemical Bonding", "Thermodynamics & Equilibrium", "Electrochemistry", "Organic Reaction Mechanisms", "Hydrocarbons", "Coordination Compounds", "Acids, Bases & Salts"],
                10,
            ),
            (
                "Biology", "biology",
                "Cell Biology, Genetics, Human Physiology, Plant Physiology, Ecology, and Biotechnology.",
                "#0891B2", "Dna",
                ["Cell Structure & Division", "Genetics & Inheritance", "Molecular Basis of Inheritance", "Human Physiology", "Plant Physiology", "Ecology & Environment", "Biotechnology", "Evolution"],
                10,
            ),
        ]
        subjects = {}
        for name, slug, desc, color, icon, topics, thresh in subject_defs:
            subj = db.query(Subject).filter(Subject.slug == slug).first()
            if not subj:
                subj = Subject(
                    name=name, slug=slug, description=desc,
                    color_hex=color, icon_name=icon,
                    default_topics_json=topics, pending_alert_threshold=thresh,
                )
                db.add(subj)
                db.flush()
            subjects[name] = subj

        # Skip duplicating demo records if demo student already exists
        if db.query(User).filter(User.email == "student@doubtbridge.edu").first():
            print("[SKIP] Demo data already seeded. Nothing changed.")
            return

        # 2. Demo Users
        students = []
        student_specs = [
            ("Aarav Sharma", "student@doubtbridge.edu", "Student@123", "9876543210", "en", "DB2026-01", "Undergraduate", "National Institute of Science", "MPC"),
            ("Priya Reddy", "priya@doubtbridge.edu", "Student@123", "9876543211", "te", "DB2026-02", "Intermediate 2nd Year", "Sri Vidya Junior College", "MPC"),
            ("Rohan Verma", "rohan@doubtbridge.edu", "Student@123", "9876543212", "en", "DB2026-03", "Undergraduate", "National Institute of Science", "B.Sc Physics"),
            ("Ananya Nair", "ananya@doubtbridge.edu", "Student@123", "9876543213", "en", "DB2026-04", "Class 12", "Kendriya Academy", "BiPC"),
        ]
        for fname, email, pwd, phone, lang, roll, grade, inst, stream in student_specs:
            u = User(full_name=fname, email=email, password_hash=hash_password(pwd), role="student", phone=phone, preferred_language=lang)
            db.add(u)
            db.flush()
            db.add(StudentProfile(user_id=u.id, roll_number=roll, grade_level=grade, institution=inst, stream=stream, bio="Curious learner passionate about STEM."))
            students.append(u)

        teachers = []
        teacher_specs = [
            ("Dr. Kavitha Rao", "teacher@doubtbridge.edu", "Teacher@123", "9848011223", "FAC-101", "Mathematics", "Calculus & Differential Equations", "Ph.D. in Applied Mathematics", 12),
            ("Prof. Vikram Patel", "physics@doubtbridge.edu", "Teacher@123", "9848011224", "FAC-102", "Physics", "Electromagnetism & Mechanics", "M.Sc. Physics, GATE Qualified", 9),
        ]
        for fname, email, pwd, phone, emp, dept, spec, qual, exp in teacher_specs:
            u = User(full_name=fname, email=email, password_hash=hash_password(pwd), role="teacher", phone=phone, preferred_language="en")
            db.add(u)
            db.flush()
            db.add(TeacherProfile(user_id=u.id, employee_id=emp, department=dept, specialization=spec, qualification=qual, years_experience=exp, alert_threshold_default=10, bio=f"Senior faculty specializing in {spec}."))
            teachers.append(u)

        kavitha, vikram = teachers
        now = now_ist()

        def add_doubt(student, subj_name, topic, title, question, input_type="text", status="pending",
                      days_ago=1, hours_ago=2, escalated=False, is_faq=False, voice_lang=None,
                      answer_tuple=None, telugu_text=None):
            subj = subjects[subj_name]
            created = now - timedelta(days=days_ago, hours=hours_ago)
            d = Doubt(
                student_id=student.id,
                subject_id=subj.id,
                topic=topic,
                title=title,
                question_text=question,
                input_type=input_type,
                voice_language=voice_lang,
                status=status,
                ai_classified_subject=subj_name,
                ai_classified_topic=topic,
                ai_confidence="high" if answer_tuple and answer_tuple[0] == "ai" else None,
                escalated_to_teacher=escalated,
                escalation_reason="Student requested detailed teacher walkthrough." if escalated else None,
                similarity_group_key=build_similarity_key(subj_name, topic, f"{title} {question}"),
                view_count=18 if is_faq else 4,
                is_faq=is_faq,
                created_at=created,
                updated_at=created,
                resolved_at=created + timedelta(hours=1) if status == "resolved" else None,
            )
            db.add(d)
            db.flush()

            conv = Conversation(doubt_id=d.id, student_id=student.id, title=title, last_message_at=created, created_at=created)
            db.add(conv)
            db.flush()
            db.add(ConversationMessage(conversation_id=conv.id, sender_role="student", sender_user_id=student.id, action_type=f"submit_{input_type}", content=question, language=voice_lang or "en", created_at=created))

            if answer_tuple:
                author, teacher_obj, content, steps, example = answer_tuple
                ans = Answer(
                    doubt_id=d.id,
                    author_type=author,
                    teacher_id=teacher_obj.id if teacher_obj else None,
                    content=content,
                    step_by_step=steps,
                    example_text=example,
                    telugu_explanation=telugu_text,
                    ai_model="gemini-2.5-flash" if author == "ai" else None,
                    ai_confidence_score=0.92 if author == "ai" else None,
                    is_primary=True,
                    created_at=created + timedelta(minutes=10),
                )
                db.add(ans)
                db.flush()
                db.add(ConversationMessage(
                    conversation_id=conv.id,
                    sender_role=author,
                    sender_user_id=teacher_obj.id if teacher_obj else None,
                    action_type="teacher_answer" if author == "teacher" else "initial_answer",
                    content=f"{content}\n\n### Step-by-Step\n{steps}",
                    language="en",
                    created_at=created + timedelta(minutes=10),
                ))
                conv.last_message_at = created + timedelta(minutes=10)
            return d

        # 3. High-volume PENDING Mathematics doubts (14 pending => crosses threshold of 10!)
        math_pending_items = [
            (students[0], "Integration", "Integration by parts for x * e^(2x)", "How do I evaluate $\\int x e^{2x} \\, dx$ using integration by parts and choose $u$ and $dv$ correctly?", "text", False),
            (students[1], "Integration", "Definite integral of sin(x)/(sin(x)+cos(x))", "Why does the King's property $\\int_0^a f(x)dx = \\int_0^a f(a-x)dx$ simplify $\\int_0^{\\pi/2} \\frac{\\sin x}{\\sin x + \\cos x} dx$?", "voice", False),
            (students[2], "Integration", "Partial fractions in integration", "When integrating $\\frac{2x+3}{(x-1)(x+2)}$, how do we find the constants $A$ and $B$ quickly?", "text", True),
            (students[3], "Integration", "Choosing u in integration by parts (LIATE rule)", "Can someone explain why the LIATE rule works when solving $\\int x \\ln(x)\\,dx$?", "text", False),
            (students[0], "Differentiation", "Chain rule for sin^2(3x + 1)", "Find $\\frac{d}{dx}[\\sin^2(3x+1)]$ step-by-step. I keep missing the inner derivative.", "text", False),
            (students[1], "Differentiation", "Implicit differentiation of x^2 + xy + y^2 = 7", "How do we differentiate $x^2 + xy + y^2 = 7$ with respect to $x$ to solve for $\\frac{dy}{dx}$?", "text", True),
            (students[2], "Differentiation", "Logarithmic differentiation for x^x", "Why can't we apply the power rule to $y = x^x$, and how does taking $\\ln$ on both sides solve it?", "text", False),
            (students[3], "Differentiation", "Derivative of inverse trigonometric function tan^-1(x)", "Please derive $\\frac{d}{dx}(\\tan^{-1} x) = \\frac{1}{1+x^2}$ using implicit differentiation.", "text", False),
            (students[0], "Differential Equations", "Integrating factor for linear ODE dy/dx + Py = Q", "How do we derive and use the integrating factor $e^{\\int P\\,dx}$ for first-order linear differential equations?", "text", True),
            (students[1], "Differential Equations", "Variable separable method for dy/dx = xy", "Solve the differential equation $\\frac{dy}{dx} = xy$ given $y(0) = 2$.", "voice", False),
            (students[2], "Differential Equations", "Homogeneous differential equation substitution y = vx", "Why do we substitute $y = vx$ when solving homogeneous differential equations?", "text", False),
            (students[3], "Differential Equations", "Order vs degree of a differential equation", "What is the exact difference between order and degree when a derivative is inside a sine or square root?", "text", False),
            (students[0], "Integration", "Substitution rule for integral of 2x cos(x^2)", "How do I spot the right substitution $t = g(x)$ in $\\int 2x \\cos(x^2)\\,dx$?", "text", False),
            (students[1], "Differentiation", "Mean Value Theorem geometric interpretation", "How is Lagrange's Mean Value Theorem different from Rolle's Theorem on a graph?", "text", False),
        ]
        math_doubt_objs = []
        for idx, (st, top, ttl, qtxt, itype, esc) in enumerate(math_pending_items):
            d = add_doubt(
                st, "Mathematics", top, ttl, qtxt,
                input_type=itype,
                voice_lang="te" if itype == "voice" else None,
                status="waiting_for_teacher" if esc else "pending",
                days_ago=idx % 4, hours_ago=(idx * 2) % 12,
                escalated=esc,
            )
            math_doubt_objs.append(d)

        # 4. Pending doubts in other subjects (below threshold 10)
        add_doubt(students[0], "Physics", "Electrostatics", "Gauss's law for an infinite charged sheet", "Why is the electric field near a large uniformly charged sheet independent of distance $r$?", days_ago=1, hours_ago=3)
        add_doubt(students[2], "Physics", "Current Electricity", "Kirchhoff's loop sign convention", "I get confused with plus and minus signs in Kirchhoff's Voltage Law (KVL). Can you give a clear rule?", days_ago=2, hours_ago=1, escalated=True)
        add_doubt(students[1], "Physics", "Ray Optics", "Total internal reflection critical angle", "Why does total internal reflection happen only when light travels from denser to rarer medium?", days_ago=0, hours_ago=5)
        add_doubt(students[3], "Chemistry", "Organic Reaction Mechanisms", "SN1 vs SN2 reaction speed", "Why do tertiary haloalkanes prefer SN1 while primary haloalkanes prefer SN2 mechanisms?", days_ago=1, hours_ago=4)
        add_doubt(students[2], "Chemistry", "Electrochemistry", "Nernst equation application at 298 K", "How does the Nernst equation simplify to $E = E^\\circ - \\frac{0.0591}{n}\\log_{10} Q$?", days_ago=3, hours_ago=2)
        add_doubt(students[3], "Biology", "Genetics & Inheritance", "Incomplete dominance vs codominance", "How can I clearly distinguish incomplete dominance from codominance with examples?", days_ago=2, hours_ago=3)
        add_doubt(students[1], "Biology", "Cell Structure & Division", "Mitosis vs Meiosis chromosome count", "Why does meiosis produce haploid cells while mitosis preserves the diploid chromosome number?", days_ago=1, hours_ago=6)

        # 5. Answered & FAQ doubts (rich math + Telugu!)
        d_ans1 = add_doubt(
            students[0], "Mathematics", "Differentiation", "Product Rule for x^2 * sin(x)",
            "Find the derivative of $f(x) = x^2 \\sin(x)$ using the product rule.",
            status="teacher_answered", days_ago=3, hours_ago=4, is_faq=True,
            answer_tuple=(
                "teacher", kavitha,
                "The derivative is $f'(x) = 2x\\sin(x) + x^2\\cos(x)$.",
                "1. Identify $u(x) = x^2$ and $v(x) = \\sin(x)$.\n2. Compute $u'(x) = 2x$ and $v'(x) = \\cos(x)$.\n3. Apply the product rule $(uv)' = u'v + uv'$.\n4. Substitute: $f'(x) = 2x\\sin(x) + x^2\\cos(x)$.",
                "If $f(x) = x e^x$, then $f'(x) = (1)e^x + x e^x = (1 + x)e^x$.",
            ),
            telugu_text="లబ్ధ నియమం (Product Rule): $(uv)' = u'v + uv'$. ఇక్కడ $u = x^2$, $v = \\sin(x)$. కాబట్టి $f'(x) = 2x\\sin(x) + x^2\\cos(x)$.",
        )
        d_ans2 = add_doubt(
            students[2], "Physics", "Kinematics", "Projectile motion maximum range angle",
            "Prove that a projectile reaches maximum horizontal range when launched at $45^\\circ$ (ignoring air resistance).",
            status="resolved", days_ago=4, hours_ago=1, is_faq=True,
            answer_tuple=(
                "ai", None,
                "Horizontal range is $R = \\frac{u^2 \\sin(2\\theta)}{g}$. Since $\\sin(2\\theta)$ attains its maximum value of $1$ at $2\\theta = 90^\\circ$, the range is maximum when $\\theta = 45^\\circ$.",
                "1. Horizontal velocity: $u_x = u\\cos\\theta$.\n2. Time of flight: $T = \\frac{2u\\sin\\theta}{g}$.\n3. Range: $R = u_x T = \\frac{2u^2\\sin\\theta\\cos\\theta}{g} = \\frac{u^2\\sin(2\\theta)}{g}$.\n4. Maximize $\\sin(2\\theta) = 1 \\Rightarrow 2\\theta = 90^\\circ \\Rightarrow \\theta = 45^\\circ$.",
                "At $u = 20\\text{ m/s}$ and $g = 10\\text{ m/s}^2$, $R_{\\max} = \\frac{400}{10} = 40\\text{ m}$.",
            ),
            telugu_text="ప్రక్షేపక వ్యాప్తి సూత్రం $R = \\frac{u^2 \\sin(2\\theta)}{g}$. $\\sin(2\\theta)$ గరిష్ట విలువ $1$ కాబట్టి $2\\theta = 90^\\circ$, అనగా $\\theta = 45^\\circ$ వద్ద గరిష్ట దూరం వస్తుంది.",
        )
        d_ans3 = add_doubt(
            students[3], "Chemistry", "Chemical Bonding", "Why is H2O bent while CO2 is linear?",
            "Explain using VSEPR theory why water ($\\text{H}_2\\text{O}$) has a bent shape whereas carbon dioxide ($\\text{CO}_2$) is linear.",
            status="ai_answered", days_ago=5, hours_ago=2, is_faq=True,
            answer_tuple=(
                "ai", None,
                "$\\text{H}_2\\text{O}$ has 2 bonding pairs and 2 lone pairs on oxygen (tetrahedral electron geometry, **bent** molecular shape at $\\approx 104.5^\\circ$). $\\text{CO}_2$ has 2 double bonds and 0 lone pairs on carbon (**linear** at $180^\\circ$).",
                "1. Count valence electrons around central atom.\n2. In $\\text{H}_2\\text{O}$: oxygen has 2 bonding pairs + 2 lone pairs. Lone pair–lone pair repulsion compresses the H–O–H angle to $104.5^\\circ$.\n3. In $\\text{CO}_2$: carbon forms two double bonds (2 electron domains, no lone pairs), maximizing separation at $180^\\circ$.",
                "$\\text{SO}_2$ is also bent because sulfur carries a lone pair, whereas $\\text{BeCl}_2$ is linear.",
            ),
            telugu_text="VSEPR సిద్ధాంతం ప్రకారం $\\text{H}_2\\text{O}$ లో ఆక్సిజన్‌పై 2 ఒంటరి జంటలు (lone pairs) ఉండటంతో అది వంగిన (bent) ఆకారంలో ($104.5^\\circ$) ఉంటుంది. $\\text{CO}_2$ లో ఒంటరి జంటలు లేనందున సరళరేఖ (linear) ఆకారంలో ($180^\\circ$) ఉంటుంది.",
        )
        d_ans4 = add_doubt(
            students[1], "Biology", "Molecular Basis of Inheritance", "Role of DNA polymerase vs RNA polymerase",
            "What is the key difference between DNA polymerase and RNA polymerase during nucleic acid synthesis?",
            status="teacher_answered", days_ago=2, hours_ago=5, is_faq=True,
            answer_tuple=(
                "teacher", vikram,
                "DNA polymerase synthesizes DNA during **replication** and **requires a primer**. RNA polymerase synthesizes RNA during **transcription** and **does not require a primer**.",
                "1. **Template:** Both read the DNA template strand $3' \\to 5'$ and synthesize $5' \\to 3'$.\n2. **Product:** DNA polymerase adds dNTPs (A, T, G, C); RNA polymerase adds NTPs (A, U, G, C).\n3. **Primer:** DNA polymerase needs a short RNA primer; RNA polymerase starts de novo at a promoter.\n4. **Proofreading:** DNA polymerase has $3'\\to 5'$ exonuclease proofreading.",
                "PCR uses Taq DNA polymerase with primers to amplify DNA fragments.",
            ),
            telugu_text="DNA పాలిమరేస్ DNA ప్రతిరూపణలో పనిచేసి ప్రైమర్ అవసరమవుతుంది. RNA పాలిమరేస్ ట్రాన్స్క్రిప్షన్‌లో RNA తయారు చేస్తుంది మరియు దీనికి ప్రైమర్ అవసరం లేదు.",
        )

        # Saved bookmarks & feedback
        db.add(SavedAnswer(student_id=students[0].id, doubt_id=d_ans1.id, note="Important for Calculus midterm"))
        db.add(SavedAnswer(student_id=students[0].id, doubt_id=d_ans2.id, note="Projectile derivation"))
        db.add(StudentFeedback(student_id=students[0].id, doubt_id=d_ans2.id, rating=5, is_helpful=True, comment="Very clear step-by-step derivation!"))
        db.add(StudentFeedback(student_id=students[3].id, doubt_id=d_ans3.id, rating=5, is_helpful=True, comment="Loved the VSEPR comparison."))

        # 6. Smart Doubt Sessions (anchored dynamically to today IST!)
        # Session A: Tomorrow (within 24h so 24h reminder fires automatically!)
        s1_dt = now + timedelta(hours=18)
        s1_start = time(s1_dt.hour, 0)
        s1_end = time((s1_dt.hour + 1) % 24, 0)
        if s1_end <= s1_start:
            s1_start = time(16, 0)
            s1_end = time(17, 0)
            s1_dt = now + timedelta(days=1)

        sess1 = DoubtSession(
            title="Mathematics Doubt Clearing Session",
            description="High-volume live session covering student doubts on Differentiation, Integration by Parts, and First-Order Differential Equations.",
            subject_id=subjects["Mathematics"].id,
            teacher_id=kavitha.id,
            session_date=s1_dt.date(),
            start_time=s1_start,
            end_time=s1_end,
            meeting_mode="online",
            meeting_link="https://meet.google.com/dbt-brdg-math",
            classroom_location="Room 204 (Optional Hybrid)",
            visibility="all_students",
            status="registration_open",
            max_students=60,
            pending_doubts_snapshot=14,
        )
        db.add(sess1)
        db.flush()
        for tname in ["Differentiation", "Integration", "Differential Equations"]:
            db.add(SessionTopic(session_id=sess1.id, topic_name=tname))
        for d in math_doubt_objs[:4]:
            db.add(SessionDoubt(session_id=sess1.id, doubt_id=d.id, cluster_label=d.topic, selected_for_discussion=True))
            d.status = "waiting_for_session"
        for st in students[:3]:
            db.add(SessionRegistration(session_id=sess1.id, student_id=st.id, status="registered"))

        # Session B: 3 days later
        s2_date = (now + timedelta(days=3)).date()
        sess2 = DoubtSession(
            title="Physics Electrostatics & Circuits Workshop",
            description="Solving tricky Kirchhoff loop problems, Gauss's Law symmetry, and ray optics concepts.",
            subject_id=subjects["Physics"].id,
            teacher_id=vikram.id,
            session_date=s2_date,
            start_time=time(16, 0),
            end_time=time(17, 30),
            meeting_mode="hybrid",
            meeting_link="https://meet.google.com/dbt-brdg-phys",
            classroom_location="Science Block – Seminar Hall B",
            visibility="all_students",
            status="registration_open",
            max_students=50,
            pending_doubts_snapshot=3,
        )
        db.add(sess2)
        db.flush()
        for tname in ["Electrostatics", "Current Electricity", "Ray Optics"]:
            db.add(SessionTopic(session_id=sess2.id, topic_name=tname))
        db.add(SessionRegistration(session_id=sess2.id, student_id=students[0].id, status="registered"))

        # Session C: Completed past session with attendance history
        s3_date = (now - timedelta(days=4)).date()
        sess3 = DoubtSession(
            title="Calculus Foundations Recap Session",
            description="Completed review session on Product Rule, Chain Rule, and standard trigonometric derivatives.",
            subject_id=subjects["Mathematics"].id,
            teacher_id=kavitha.id,
            session_date=s3_date,
            start_time=time(15, 0),
            end_time=time(16, 0),
            meeting_mode="online",
            meeting_link="https://meet.google.com/dbt-brdg-calc",
            visibility="all_students",
            status="completed",
            max_students=60,
            pending_doubts_snapshot=8,
            session_notes="Covered product rule, chain rule, and 5 exam-level problems. Key takeaway: always verify inner derivatives when applying chain rule.",
        )
        db.add(sess3)
        db.flush()
        db.add(SessionTopic(session_id=sess3.id, topic_name="Differentiation"))
        for idx, st in enumerate(students):
            db.add(SessionRegistration(session_id=sess3.id, student_id=st.id, status="registered"))
            db.add(SessionAttendance(
                session_id=sess3.id,
                student_id=st.id,
                attendance_status="present" if idx != 2 else "absent",
                marked_by=kavitha.id,
                remarks="Participated actively" if idx != 2 else "Absent – notes shared",
            ))

        # 7. High-volume notification alert for teachers + welcome notifications for students
        check_and_notify_high_volume(db, subjects["Mathematics"].id)
        db.add(Notification(
            user_id=students[0].id,
            notification_type="session_scheduled",
            title="Upcoming: Mathematics Doubt Clearing Session",
            message=f"Dr. Kavitha Rao scheduled a Mathematics session on {sess1.session_date.strftime('%d %b %Y')} at {sess1.start_time.strftime('%I:%M %p')} IST. You are registered!",
            related_entity_type="session",
            related_entity_id=sess1.id,
            dedupe_key=f"seed:sess1:st_{students[0].id}",
        ))
        db.add(Notification(
            user_id=students[0].id,
            notification_type="teacher_answer",
            title="Verified Answer Posted by Dr. Kavitha Rao",
            message="Your doubt 'Product Rule for x^2 * sin(x)' has a verified step-by-step teacher solution.",
            related_entity_type="doubt",
            related_entity_id=d_ans1.id,
            dedupe_key=f"seed:ans1:st_{students[0].id}",
        ))

        db.commit()
        print("[OK] Seeded Doubt Bridge demo data successfully!")
        print("     Student demo: student@doubtbridge.edu / Student@123")
        print("     Teacher demo: teacher@doubtbridge.edu / Teacher@123")
        print("     Physics Faculty: physics@doubtbridge.edu / Teacher@123")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()

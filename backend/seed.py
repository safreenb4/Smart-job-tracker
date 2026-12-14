from datetime import date, timedelta
from sqlalchemy.orm import Session
from .models import Application


def build_seed_records():
    today = date.today()

    def offset(days: int) -> str:
        return (today + timedelta(days=days)).isoformat()

    return [
        {
            "company_name": "Stripe",
            "job_title": "Senior Frontend Engineer",
            "description": "Build resilient checkout and billing dashboard components in React and TypeScript with high accessibility standards.",
            "location": "San Francisco, CA (Hybrid)",
            "employment_type": "Full-time",
            "salary_range": "$175,000 - $205,000",
            "job_url": "https://stripe.com/jobs",
            "application_source": "Referral",
            "application_date": offset(-24),
            "interview_date": offset(3),
            "status": "Technical Round",
            "notes": "Completed recruiter screen with positive feedback. System design and React architecture round scheduled with staff engineers.",
        },
        {
            "company_name": "Linear",
            "job_title": "Product Engineer",
            "description": "Craft high-speed, local-first project management experiences with crisp keyboard interactions and sync reliability.",
            "location": "Remote (US / EU)",
            "employment_type": "Full-time",
            "salary_range": "$165,000 - $195,000",
            "job_url": "https://linear.app/careers",
            "application_source": "Company Website",
            "application_date": offset(-31),
            "interview_date": offset(-4),
            "status": "Offered",
            "notes": "Received verbal and written offer package. Reviewing equity vesting schedule and start date options.",
        },
        {
            "company_name": "Datadog",
            "job_title": "Full-Stack Software Engineer",
            "description": "Develop real-time observability dashboards and query APIs handling high-cardinality telemetry metrics.",
            "location": "New York, NY",
            "employment_type": "Full-time",
            "salary_range": "$160,000 - $188,000",
            "job_url": "https://careers.datadoghq.com",
            "application_source": "LinkedIn",
            "application_date": offset(-18),
            "interview_date": offset(6),
            "status": "Interview Scheduled",
            "notes": "Hiring manager call confirmed. Prepare examples of high-throughput API pagination and SQL performance tuning.",
        },
        {
            "company_name": "Figma",
            "job_title": "Design Systems Engineer",
            "description": "Partner with product designers to evolve shared component primitives, tokens, and performance benchmarks.",
            "location": "San Francisco, CA",
            "employment_type": "Full-time",
            "salary_range": "$180,000 - $210,000",
            "job_url": "https://www.figma.com/careers",
            "application_source": "Referral",
            "application_date": offset(-14),
            "interview_date": offset(1),
            "status": "HR Round",
            "notes": "Final behavioral and compensation alignment discussion with recruiting lead.",
        },
        {
            "company_name": "Vercel",
            "job_title": "Senior Software Engineer, DX",
            "description": "Improve developer build workflows, deployment observability, and edge runtime diagnostics.",
            "location": "Remote (US)",
            "employment_type": "Full-time",
            "salary_range": "$170,000 - $195,000",
            "job_url": "https://vercel.com/careers",
            "application_source": "Company Website",
            "application_date": offset(-9),
            "interview_date": None,
            "status": "Under Review",
            "notes": "Application confirmed in review by engineering manager. Shared open-source portfolio link.",
        },
        {
            "company_name": "Plaid",
            "job_title": "Backend Engineer, Core APIs",
            "description": "Design reliable financial data aggregation services, schema validation pipelines, and customer webhooks.",
            "location": "San Francisco, CA (Hybrid)",
            "employment_type": "Full-time",
            "salary_range": "$168,000 - $192,000",
            "job_url": "https://plaid.com/careers",
            "application_source": "Recruiter",
            "application_date": offset(-5),
            "interview_date": None,
            "status": "Applied",
            "notes": "Submitted tailored resume highlighting Python FastAPI and PostgreSQL/SQLite service design.",
        },
        {
            "company_name": "Atlassian",
            "job_title": "Frontend Platform Engineer",
            "description": "Build accessible enterprise collaboration tables, filtering pipelines, and analytics views across Jira.",
            "location": "Austin, TX (Remote)",
            "employment_type": "Full-time",
            "salary_range": "$155,000 - $178,000",
            "job_url": "https://www.atlassian.com/company/careers",
            "application_source": "LinkedIn",
            "application_date": offset(-48),
            "interview_date": offset(-29),
            "status": "Rejected",
            "notes": "Completed technical screen. Good feedback on TypeScript craft; role filled internally.",
        },
        {
            "company_name": "Notion",
            "job_title": "Full-Stack Product Engineer",
            "description": "Ship collaborative workspace features, structured database views, and fast client state synchronization.",
            "location": "San Francisco, CA",
            "employment_type": "Full-time",
            "salary_range": "$172,000 - $200,000",
            "job_url": "https://www.notion.so/careers",
            "application_source": "Wellfound",
            "application_date": offset(-40),
            "interview_date": offset(9),
            "status": "Technical Round",
            "notes": "Take-home UI architecture exercise approved. Pairing session scheduled next week.",
        },
        {
            "company_name": "Shopify",
            "job_title": "Senior Web Engineer",
            "description": "Optimize merchant admin analytics and real-time order workflows serving millions of storefronts.",
            "location": "Remote (North America)",
            "employment_type": "Full-time",
            "salary_range": "$158,000 - $182,000",
            "job_url": "https://www.shopify.com/careers",
            "application_source": "LinkedIn",
            "application_date": offset(-65),
            "interview_date": offset(-45),
            "status": "Rejected",
            "notes": "Reached technical panel; decided to focus on roles with closer product-engineering scope.",
        },
        {
            "company_name": "Retool",
            "job_title": "Solutions & UI Engineer",
            "description": "Work on visual app builder components, SQL query runners, and enterprise SaaS workflow integrations.",
            "location": "New York, NY (Hybrid)",
            "employment_type": "Contract",
            "salary_range": "$95/hr - $115/hr",
            "job_url": "https://retool.com/careers",
            "application_source": "Recruiter",
            "application_date": offset(-2),
            "interview_date": None,
            "status": "Applied",
            "notes": "6-month contract-to-hire option. Awaiting initial recruiter scheduling.",
        },
        {
            "company_name": "Ramp",
            "job_title": "Software Engineer, Financial Analytics",
            "description": "Build spend intelligence dashboards, anomaly views, and real-time reporting endpoints in Python and React.",
            "location": "New York, NY",
            "employment_type": "Full-time",
            "salary_range": "$175,000 - $205,000",
            "job_url": "https://ramp.com/careers",
            "application_source": "Referral",
            "application_date": offset(-78),
            "interview_date": offset(-54),
            "status": "Offered",
            "notes": "Strong engineering loop. Received competitive offer after final team matching call.",
        },
        {
            "company_name": "Cloudflare",
            "job_title": "Dashboard Experience Engineer",
            "description": "Develop intuitive network analytics tables, traffic charts, and zero-trust configuration flows.",
            "location": "Austin, TX (Hybrid)",
            "employment_type": "Full-time",
            "salary_range": "$152,000 - $176,000",
            "job_url": "https://www.cloudflare.com/careers",
            "application_source": "Indeed",
            "application_date": offset(-12),
            "interview_date": None,
            "status": "Under Review",
            "notes": "Recruiter confirmed profile forwarded to the Core Dashboard team.",
        },
    ]


def seed_sample_applications(db: Session, user_id: int, force: bool = False) -> int:
    existing_count = db.query(Application).filter(Application.user_id == user_id).count()
    if existing_count > 0 and not force:
        return 0

    if force:
        db.query(Application).filter(Application.user_id == user_id).delete()
        db.commit()

    records = [Application(user_id=user_id, **item) for item in build_seed_records()]
    db.add_all(records)
    db.commit()
    return len(records)

🏆 CodeArena 💻⚡
_Where coders compete, learn, and rise to the top._
⚡ Overview
CodeArena is a full-stack competitive programming platform inspired by platforms like LeetCode and Codeforces — built with React.js, Supabase, and Google Gemini AI. It allows users to:
- Create and host coding contests 🧑‍💻
- Compete with others in real-time 🏁
- Solve challenges, run code, and test with live outputs 💡
- Generate formatted HTML problem statements using AI 🤖

💻 Built for developers, by developers — because coding should be a battle worth fighting.
🧩 Features
✅ Contest Management
- Create, edit, and delete contests
- Add multiple coding problems per contest
- View upcoming, running, and past contests

✅ AI Problem Generator (Gemini Integration)
- Paste a raw problem statement and get a formatted HTML version using Google’s Gemini API

✅ Online Code Compiler
- Supports multiple languages (C++, Java, Python, JavaScript, Go, Rust, etc.)
- Run and test your code instantly via Piston API

✅ Supabase Integration
- Real-time database for contests, problems, and user registrations

✅ Modern UI
- Built using React + Vite with Tailwind CSS
- Clean, minimal, and responsive
🏗️ Tech Stack
•	Frontend: React.js (Vite)
•	Backend: Supabase (PostgreSQL + Auth)
•	AI Service: Google Gemini API
•	Code Execution: Piston API
•	Styling: Tailwind CSS
•	Hosting: GitHub Pages / Vercel (optional)
⚙️ Installation & Setup
Prerequisites: Node.js 22.13 or newer, as declared in `package.json` under `engines`.

1. Clone the repo:
   git clone https://github.com/Dishankaswal/CodeArena.git
   cd CodeArena

2. Install dependencies:
   npm install

3. Copy the environment template:
   cp .env.example .env

4. Open .env and set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
   to your project's URL and publishable/anon key from the Supabase dashboard.
   These values are visible in the browser; never use a privileged secret key.

5. Start the development server:
   npm run dev

6. Visit http://localhost:5173

7. Run lint, unit/DOM tests, and the production build:
   npm run lint
   npm test
   npm run build

The React DOM tests use an explicit Supabase mock; they do not contact the configured
project. Edge Function tests should be added to CI when those functions are added.
`npm run check:secrets` checks source for forbidden credential patterns and runs
Gitleaks. On pull requests, CI scans the commit range as well as the current source.
A live project connection, Gemini quota, and real executor isolation are separate
release checks, not implied by CI.

The GitHub Actions workflow runs install, audit, lint, tests, build, secret scanning,
and disposable database grants checks on pushes and pull requests.
It is ready for review; it does not deploy the application.

Task 3 restricts question rows to creators and registered contestants after the contest starts. Hidden test-case storage and server-side judging remain a separate follow-up; the current `test_cases` field is still available to clients that are allowed to read those rows.

Database integration checks require a disposable Supabase instance with the reviewed migrations already applied. They create synthetic users and contests through the real Auth and REST APIs. Configure the instance's values in your shell (never commit them):
   export SUPABASE_TEST_URL=http://127.0.0.1:54321
   export SUPABASE_TEST_PUBLISHABLE_KEY=your-local-publishable-key
   export SUPABASE_TEST_SECRET_KEY=your-local-secret-key
   npm run test:db

The suite is excluded from the default `npm test` command because it requires credentials and writes integration data. Remote database writes are refused by default; set `SUPABASE_ALLOW_REMOTE_TEST=true` only after independently confirming the configured project is disposable and approved for testing.

For an isolated grant-matrix run, `npm run test:db:fresh` creates a disposable PostgreSQL 17 container, deliberately seeds legacy table/column/PUBLIC and inherited-role privileges, applies migrations, and verifies their removal using real database roles. The container is stopped and removed when the run finishes. No existing Supabase database is reset, and Docker is the only requirement for this check.

To run the full Auth/REST flow from an empty local Supabase, use the separately guarded command:
   CODEARENA_ALLOW_LOCAL_RESET=DELETE_TEST_DATA npm run test:db:reset

That command explicitly resets the entire local Supabase before running the integration suite. The guard prevents the reset unless it is deliberately enabled. Never enable it on a database containing data you want to keep. Supabase CLI credentials stay in process memory, and test output does not print or log local keys.

To inspect hosted table/column privileges without modifying them, run these read-only inventories for raw ACLs, PUBLIC, and role membership separately:
   supabase db query --remote --read-only --file supabase/tests/current_public_grants.sql
   supabase db query --remote --read-only --file supabase/tests/current_role_memberships.sql

Before deploying, also run the effective matrix check:
   supabase db query --remote --read-only --file supabase/tests/task_3_effective_privilege_check.sql

The check accounts for inherited privileges as well as direct grants and fails with `TASK3_INHERITED_PRIVILEGE_BLOCKER` if access exceeds the matrix. Stop deployment and review the implicated roles. Remediate only the specific unwanted privilege, without automatically removing memberships, then rerun the check. `task_3_targeted_remediation.sql` demonstrates that on the disposable fixture's parent role only; do not run it blindly against another role.

Apply the reviewed migration through the approved deployment process to change hosted grants; do not use an ad-hoc SQL-editor grant fix. Hidden test-case storage and server-side judging remain covered by Task 4, not this grant matrix.

🧠 Folder Structure
📦 CodeArena
 ┣ 📂 src
 ┃ ┣ 📂 components → Reusable UI components (Navbar, ContestCard, etc.)
 ┃ ┣ 📂 pages → App pages (Home, CreateContest, AddQuestions, etc.)
 ┃ ┣ 📜 supabaseClient.js → Supabase configuration
 ┃ ┣ 📜 main.jsx
 ┃ ┗ 📜 App.jsx
 ┣ 📜 package.json
 ┣ 📜 vite.config.js
 ┣ 📜 postcss.config.js
 ┗ 📜 README.md
🚀 Future Improvements
- [ ] Add leaderboard system
- [ ] Add submission tracking
- [ ] Real-time contest timer
- [ ] Enhanced AI-based problem grading
- [ ] User profiles and badges system

🧑‍💻 Author
Dishank Aswal
📧 dishankaswal2002@gmail.com | dishankaswalau@gmail.com
🌐 GitHub: https://github.com/Dishankaswal
🔗 LinkedIn: https://www.linkedin.com/in/dishankaswal/

“Code is not just logic — it’s art, creativity, and competition.” 💻⚡

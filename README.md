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
Prerequisites: Node.js 22.12 or newer.

1. Clone the repo:
   git clone https://github.com/Dishankaswal/CodeArena.git
   cd CodeArena

2. Install dependencies:
   npm ci

3. Copy the environment variable template:
   cp .env.example .env

4. Update `.env` with your Supabase project URL and publishable/anon key:
   VITE_SUPABASE_URL=https://your-project-ref.supabase.co
   VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key

   Vite embeds `VITE_*` values in the browser bundle. Never use a Supabase privileged secret key here.

   A fresh Supabase project must also have the reviewed migrations and judging function configured before contest data and hidden tests can work. See the deployment requirements below.

5. Start the development server:
   npm run dev

6. Visit http://localhost:5173

✅ Verification
Run the same checks used by CI:
   npm run lint
   npm test
   npm run build

The GitHub Actions workflow runs a clean dependency installation, linting, tests, and a production build on every push and pull request. Tests mock Supabase and never require real credentials.

🔒 Hidden Test Cases
Public question rows contain question metadata and a test count, never test inputs or expected outputs. Private cases live in `contest_question_test_cases`, which has RLS enabled and browser table privileges revoked. Creators can read their own question metadata before a contest starts, but no browser role can read the private cases.

Question creation uses the owner-checked `create_contest_question` RPC so public metadata and private cases are written atomically. The `start_contest_question_judge` RPC checks authentication, contest registration, and start time, while allowing one active run and at most five starts per minute for each user. The judge accepts at most 20 cases, uses bounded concurrency, and enforces execution deadlines.

Hidden tests run through the `judge-contest-question` Edge Function and a Piston-compatible executor that you control. The executor must isolate untrusted code with CPU, memory, and execution limits and must block outbound network access. Public Piston is not permitted for hidden cases because user code receives private inputs and could attempt to expose them. Configure the trusted executor over HTTPS; plain HTTP is allowed only for local development on localhost.

Responses contain only per-case verdicts and totals, without inputs, expected outputs, compiler messages, or execution stdout. This response filtering does not replace executor sandboxing. Free-form Run Code execution is separate and still sends only user-provided code and input through Piston.

🔐 Supabase Key Rotation
Removing credentials from source control does not revoke them. After any exposure:
1. In the Supabase dashboard, open your project's API key settings and rotate or replace every exposed key. Treat an exposed privileged secret key as a critical incident.
2. Update `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` locally and in every hosting environment. Do not expose privileged secret keys to this frontend.
3. Redeploy the app, verify sign-in and contest reads/writes, and review Supabase logs for misuse of the old credentials.
4. Apply the Supabase migrations and verify deployed Row Level Security policies for every role. Contest creation must require `created_by = auth.uid()`. An anon/publishable key is safe for the browser only when access rules are correctly configured.

Old credentials may remain in Git history and previously deployed bundles even after this cleanup. Rotating them is the required remediation; rewriting shared Git history is a separate, coordinated operation. Both previously leaked keys must be rotated in their respective projects, and requests using each old key must return HTTP 401 before rotation is considered verified.

🚀 Deployment
No automatic deployment workflow is enabled. After reviewing the migrations, configure the target project manually:
1. Apply the Supabase migrations through the project's controlled migration process and verify the deployed RLS policies for anonymous users, contestants, and creators.
2. Provision an isolated Piston-compatible executor with outbound networking blocked for submitted code. Do not point the judge at public Piston.
3. Store server-only secrets in Edge Function secrets: `JUDGE_SUPABASE_SECRET_KEY` for the project database, `JUDGE_EXECUTOR_URL` for the trusted executor, and `JUDGE_EXECUTOR_TOKEN` for its authentication token. Never add these values to `.env.example`, a `VITE_*` variable, Git, or browser hosting environment variables.
4. Deploy the judging function with `supabase functions deploy judge-contest-question`, then deploy the frontend only after the backend is ready.
5. Verify creator question reads before a contest starts, denied private-table access from browser clients, registration and start-time enforcement, per-user rate limits, isolated execution, and verdict-only responses in a safe test project.
6. Confirm the hosting provider has only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, both using the rotated project's values, before enabling automatic deployment.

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
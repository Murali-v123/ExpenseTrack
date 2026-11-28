# ExpenseTrack — Premium Personal Finance Tracker

A full-stack, responsive, and secure personal finance tracker engineered for everyday personal use on mobile, tablet, and desktop devices. Built with a midnight charcoal fintech aesthetic and emerald green accents.

---

## 1. Tech Stack

- **Frontend**:
  - React.js 19 with Vite
  - Tailwind CSS v4
  - React Router DOM v7
  - Recharts (Interactive cash flow, trends & doughnut charts)
  - Lucide React (Fintech icons)
  - Axios (with HTTP-only cookie support & automatic Bearer fallback)
- **Backend**:
  - Node.js & Express.js
  - REST API architecture
  - Helmet (HTTP security headers)
  - CORS with credentials support
  - Express Rate Limit (DDoS & brute force prevention)
  - Morgan logging
- **Database**:
  - MongoDB Atlas (Cloud) / Mongoose ODM
  - Multi-index querying & schema-level validations
- **Authentication & Security**:
  - `bcryptjs` password hashing (salt rounds 10)
  - JSON Web Tokens (JWT) signed with expiration
  - Secure `httpOnly` authentication cookies (`SameSite: Lax` in dev, `SameSite: None` + `Secure` in production)
  - User ownership boundary enforcement on every database query
  - Input validation & sanitation
- **Deployment Ready**:
  - Frontend: **Vercel** (`vercel.json` rewrite routing included)
  - Backend: **Render** (Node.js web service)
  - Database: **MongoDB Atlas**

---

## 2. Architecture & Modules

The application is structured into 6 independent modules:

1. **Dashboard**
   - Available liquid balance, total all-time income, total expenses, total savings
   - Real-time monthly spending vs. income trend chart (last 6 months)
   - Monthly category expense breakdown
   - Real-time monthly budget usage progress bar with 80% warning and exceeded alert
   - Recent transactions across all activities
   - Optional Savings Goals overview (only visible if goals exist; subtle dismissible prompt if none exist)
   - Interactive Month/Year selector

2. **Expenses Module**
   - 100% independent from Savings
   - Add, edit, delete expenses
   - Categories: `Food`, `Groceries`, `Transport`, `Shopping`, `Bills`, `Education`, `Entertainment`, `Healthcare`, `Subscriptions`, `Other`
   - Payment methods: `Cash`, `UPI`, `Debit Card`, `Credit Card`, `Bank Transfer`, `Other`
   - Real-time search, category filter, payment method filter, and sorting (date, amount, title)
   - Metrics: Total spent, transaction count, average expense, largest expense
   - Monthly Budget tracking: Target budget setting, usage progress bar, 80% threshold warning, and over-budget alert

3. **Savings Module (Goals are 100% OPTIONAL)**
   - Completely separate accounting from expenses (deposits are never counted as expenses)
   - **Default View (No Goals)**: Works completely without any goals created. Displays total savings balance, general liquid savings, deposits, withdrawals, and full transaction history.
   - Non-intrusive, dismissible card to optionally create a goal. No mandatory onboarding, no popups.
   - **Optional Goals**: Laptop, Vacation, Emergency fund, Vehicle, etc.
   - Features: Target amount, current amount, target date, custom fintech icons, progress percentage, remaining amount, contribute, withdraw, mark completed, and reopen.
   - **Critical Safety Rule**: Deleting a savings goal unlinks associated savings transactions (`goalId: null`) and preserves the user's funds in General Savings.

4. **Income Module**
   - Add, edit, delete income records
   - Categories: `Salary`, `Freelance`, `Business`, `Gift`, `Refund`, `Other`
   - Filter by date, search, category, and sorting
   - Metrics: Total income, streams count, average inflow

5. **Analytics Module**
   - Month-over-month comparison metrics (% change in expenses, income, and savings)
   - 12-month Inflow vs Outflow bar chart
   - Doughnut distribution chart of spending categories
   - Payment method breakdown (UPI vs Cards vs Cash)
   - Savings goal attainment chart (only displayed if goals exist)

6. **Settings Module**
   - Profile management: Name, email update
   - Currency configuration (Default: `INR ₹` with Indian numbering system `₹1,50,000`, support for `USD $`, `EUR €`, `GBP £`, `AED`, `CAD`, etc.)
   - Password update with current password verification
   - Fintech dark theme status
   - Session logout

---

## 3. Financial Accounting Model

```
Total Income         = Sum of all Income transactions
Total Expenses       = Sum of all Expense transactions
Net Savings Balance  = Total Deposits - Total Withdrawals
Total Net Worth      = Total Income - Total Expenses
Available Balance    = Total Income - Total Expenses - Net Savings Balance
```

- **General Savings vs Goal Allocation**:
  - `General Savings = Net Savings Balance - Sum of (Goal Current Amounts)`
  - Adding a general deposit increases `Total Savings Balance` and `General Savings`.
  - Adding a goal deposit increases `Total Savings Balance` and that goal's `currentAmount`.
  - Withdrawing from a goal decreases `Total Savings Balance` and that goal's `currentAmount`.
  - Deleting a goal leaves all transaction records intact with `goalId = null`, moving that money into `General Savings`.

---

## 4. Folder Structure

```
ExpenseTrack/
├── package.json               # Root scripts for testing & running
├── README.md                  # Comprehensive documentation
├── .gitignore                 # Standard clean ignore file
│
├── client/                    # Frontend React + Vite
│   ├── index.html             # HTML entry with Inter font & favicon
│   ├── package.json           # Client dependencies (React 19, Tailwind v4, Lucide, Recharts)
│   ├── vite.config.js         # Vite configuration with proxy to port 5000
│   ├── vercel.json            # Vercel SPA routing rewrite rules
│   ├── .env.example           # Client environment template
│   └── src/
│       ├── main.jsx           # React DOM root entry
│       ├── App.jsx            # Routing and providers setup
│       ├── index.css          # Tailwind CSS styles & custom scrollbars
│       ├── context/
│       │   └── AuthContext.jsx # Auth state, login, register, logout, persistent session
│       ├── services/
│       │   └── api.js         # Axios instance, withCredentials, Bearer fallback
│       ├── utils/
│       │   └── currency.js    # Indian Rupee formatting (en-IN), date & category styles
│       ├── layouts/
│       │   ├── AppLayout.jsx  # Responsive layout wrapper
│       │   ├── Sidebar.jsx    # Desktop dark fintech sidebar
│       │   └── MobileNav.jsx  # Mobile top header and bottom tab navigation
│       ├── components/
│       │   ├── ProtectedRoute.jsx # Route security guard
│       │   └── common/
│       │       ├── StatCard.jsx       # Metric cards
│       │       ├── MonthSelector.jsx  # Month & year selector
│       │       ├── Modal.jsx          # Accessible dialog with blur backdrop
│       │       ├── AlertBanner.jsx    # Budget warning/danger alerts
│       │       └── EmptyState.jsx     # Friendly zero-state UI
│       └── pages/
│           ├── LoginPage.jsx     # Modern login screen
│           ├── RegisterPage.jsx  # Registration with currency selection
│           ├── DashboardPage.jsx # Core telemetry & charts
│           ├── ExpensesPage.jsx  # Expenses & monthly budget tracking
│           ├── SavingsPage.jsx   # Savings vault & optional goals
│           ├── IncomePage.jsx    # Income inflow streams
│           ├── AnalyticsPage.jsx # Detailed multi-month analytics
│           └── SettingsPage.jsx  # Profile, currency, password
│
└── server/                    # Backend Node.js + Express
    ├── package.json           # Server dependencies
    ├── server.js              # Express app entry, middleware, route mounting
    ├── test-suite.js          # Automated business logic and accounting test suite
    ├── .env                   # Local configuration
    ├── .env.example           # Environment template
    ├── config/
    │   └── db.js              # MongoDB Atlas connection handler
    ├── middleware/
    │   ├── auth.js            # JWT verification from httpOnly cookie / Bearer header
    │   ├── validation.js      # Input validation error formatting
    │   └── errorHandler.js    # Centralized error handling
    ├── models/
    │   ├── User.js            # User model with bcrypt pre-save hashing
    │   ├── Expense.js         # Expense model with categories & payment methods
    │   ├── Income.js          # Income model with categories
    │   ├── Savings.js         # Savings transactions (deposit/withdrawal/goalId)
    │   ├── SavingsGoal.js     # Optional goals model
    │   └── Budget.js          # Monthly expense budget model
    ├── controllers/
    │   ├── authController.js
    │   ├── expenseController.js
    │   ├── incomeController.js
    │   ├── savingsController.js
    │   ├── savingsGoalController.js
    │   ├── analyticsController.js
    │   └── budgetController.js
    └── routes/
        ├── authRoutes.js
        ├── expenseRoutes.js
        ├── incomeRoutes.js
        ├── savingsRoutes.js
        ├── savingsGoalRoutes.js
        ├── analyticsRoutes.js
        └── budgetRoutes.js
```

---

## 5. How to Run Locally

### Prerequisites
- Node.js (v18+ recommended, v22 tested)
- npm (v9+)
- A MongoDB database (MongoDB Atlas connection string or local MongoDB instance)

### Step 1: Clone or Navigate to Directory
```bash
cd ExpenseTrack
```

### Step 2: Configure Server Environment
In `server/.env`:
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@cluster0.mongodb.net/expensetrack?retryWrites=true&w=majority
JWT_SECRET=super_secret_jwt_finance_key_2026_change_in_production
JWT_EXPIRES_IN=30d
CLIENT_URL=http://localhost:5173
```

### Step 3: Run the Automated Test Suite
To verify all accounting calculations, password hashing, and goal deletion safety:
```bash
npm run test
```

### Step 4: Start the Backend Server
```bash
npm run dev:server
# Server will start on http://localhost:5000
```

### Step 5: Start the Frontend Client
In a separate terminal:
```bash
npm run dev:client
# Vite client will launch on http://localhost:5173
```
Open `http://localhost:5173` in your browser.

---

## 6. How to Configure MongoDB Atlas (Free Tier)

1. Sign up at [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas).
2. Create a new free cluster (Shared M0 - Free).
3. Under **Security > Database Access**:
   - Create a database user (e.g. `tracker_user` with a secure password).
   - Assign `Read and write to any database` role.
4. Under **Security > Network Access**:
   - Click **Add IP Address** -> Select **Allow Access From Anywhere** (`0.0.0.0/0`) so both your local machine and Render can connect.
5. Under **Deployment > Database**:
   - Click **Connect** -> Choose **Drivers** (Node.js).
   - Copy the connection string format:
     ```
     mongodb+srv://tracker_user:<password>@cluster0.abcde.mongodb.net/expensetrack?retryWrites=true&w=majority
     ```
   - Replace `<password>` with your database user's password.
   - Paste into `server/.env` as `MONGODB_URI`.

---

## 7. Deployment Instructions

### A. Deploy Backend to Render

1. Push your repository to GitHub.
2. Sign in to [Render](https://render.com).
3. Click **New +** -> **Web Service**.
4. Connect your GitHub repository.
5. Configure the service:
   - **Root Directory**: `server`
   - **Environment**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
6. Under **Environment Variables**, add:
   - `NODE_ENV`: `production`
   - `PORT`: `5000`
   - `MONGODB_URI`: `<Your MongoDB Atlas connection URI>`
   - `JWT_SECRET`: `<A strong random 64-character secret string>`
   - `JWT_EXPIRES_IN`: `30d`
   - `CLIENT_URL`: `https://your-frontend.vercel.app`
7. Click **Deploy Web Service**.
8. Note your backend URL (e.g. `https://expensetrack-api.onrender.com`).

### B. Deploy Frontend to Vercel

1. Sign in to [Vercel](https://vercel.com).
2. Click **Add New** -> **Project**.
3. Import your GitHub repository.
4. Set the **Root Directory** to `client`.
5. Under **Build and Output Settings**:
   - Framework Preset: `Vite`
   - Build Command: `npm run build`
   - Output Directory: `dist`
6. Under **Environment Variables**:
   - `VITE_API_URL`: `https://expensetrack-api.onrender.com/api`
7. Click **Deploy**.
8. Once deployed, copy your Vercel URL and update the `CLIENT_URL` in your Render backend settings.

---

## 8. Mobile & Responsive Design

- Desktop (`>= 768px`): Sticky sidebar navigation, expanded analytics cards, detailed tables with sortable columns.
- Mobile (`< 768px`): Top branding header with user profile shortcut, touch-friendly card views (no horizontal overflowing tables), docked bottom navigation bar, optimized touch buttons and modals.

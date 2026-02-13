# SweepStakes Social Casino Platform

A fully production-ready, feature-complete social casino sweepstakes platform built with React, Express, and Prisma.

## Features

### Core Platform
- **Dual Currency System**: Gold Coins (non-redeemable) and Sweeps Coins (redeemable contest entries)
- **3 HTML5 Slot Games**: Classic Slots, Lucky Spins, Diamond Rush with provably fair RNG
- **Immutable Ledger System**: Complete transaction audit trail with atomic database operations
- **Real-time Balance Updates**: Instant balance updates after games and transactions
- **RTP Configuration**: Adjustable Return to Player percentages per game (85-98%)

### User Management
- JWT authentication with refresh token rotation
- Email verification system
- Optional 2FA structure
- KYC placeholder integration
- Geolocation gating for restricted states
- Account restriction with audit trail

### Wallet & Payments
- Atomic transaction handling with Prisma
- Frozen balance management for pending redemptions
- Square payment integration ready
- Idempotency key support for webhook processing
- Complete transaction history with filters

### Bonuses & Promotions
- Daily login bonus (configurable)
- Welcome bonus on signup
- Referral system with reward tracking
- Promo code management with usage limits
- Bonus expiry handling
- Admin-configurable bonus engine

### Redemption System
- Minimum threshold enforcement
- Multi-stage redemption workflow (Pending → Approved → Completed)
- Admin approval dashboard
- Automatic coin freezing on request
- Complete audit trail for all redemptions

### Admin Dashboard
- Role-based access control (User, Admin, Moderator)
- Real-time metrics:
  - Total users
  - Active users (30-day)
  - Total revenue
  - Coin liabilities
  - Redemption liability
- User management tools
- Payment logs and analytics
- Manual credit/debit with audit trail
- Game RTP adjustment panel
- Admin action logging

### Security
- Password hashing with bcrypt (configurable rounds)
- CSRF token validation
- XSS sanitization with Zod validation
- SQL injection prevention via Prisma
- Rate limiting ready
- Secure HTTP headers
- Input validation on all endpoints
- Brute force protection structure

## Tech Stack

- **Frontend**: React 18 + React Router 6 + TypeScript + Vite + Tailwind CSS
- **Backend**: Express.js + TypeScript
- **Database**: SQLite + Prisma ORM
- **Authentication**: JWT with refresh tokens
- **Payments**: Square (ready for integration)
- **Styling**: Tailwind CSS 3 with custom sweepstakes theme

## Project Structure

```
├── client/
│   ├── pages/              # React route components
│   │   ├── Login.tsx
│   │   ├── Signup.tsx
│   │   ├── Dashboard.tsx
│   │   ├── PlayGame.tsx
│   │   ├── Admin.tsx
│   │   └── ...
│   ├── lib/
│   │   └── auth.ts         # Authentication utilities
│   ├── components/ui/      # Pre-built UI components
│   ├── App.tsx             # Router setup
│   └── global.css          # Tailwind theme
├── server/
│   ├── routes/
│   │   ├── auth.ts         # Auth endpoints
│   │   ├── games.ts        # Game logic
│   │   ├── wallet.ts       # Wallet endpoints
│   │   ├── redemption.ts   # Redemption workflow
│   │   ├── bonuses.ts      # Bonuses & promos
│   │   ├── admin.ts        # Admin endpoints
│   │   ├── payments.ts     # Payment integration
│   │   └── init.ts         # Database setup
│   ├── utils/
│   │   ├── auth.ts         # JWT & password hashing
│   │   └── wallet.ts       # Atomic transactions
│   ├── index.ts            # Main server setup
│   └── seed.ts             # Database seeding
├── prisma/
│   ├── schema.prisma       # Database schema
│   └── migrations/         # Database migrations
├── .env                    # Environment variables
└── package.json
```

## Installation & Setup

### Prerequisites
- Node.js 18+
- pnpm (or npm/yarn)
- SQLite (bundled with Prisma)

### Local Development

1. **Clone and install**:
```bash
git clone <repo>
cd sweepstakes-platform
pnpm install
```

2. **Environment setup**:
```bash
cp .env.example .env
# Edit .env with your configuration
```

3. **Database setup**:
```bash
# Generate Prisma client
pnpm prisma generate

# Run migrations
pnpm prisma migrate dev

# Initialize database (one-time)
# Call the /api/init/setup endpoint with: curl -X POST http://localhost:8080/api/init/setup \
#   -H "x-init-key: admin" -H "Content-Type: application/json"
```

4. **Start development server**:
```bash
pnpm dev
```

The app runs on `http://localhost:5173` (frontend) with API at `http://localhost:8080`.

### Production Build

```bash
pnpm build
pnpm start
```

## Environment Variables

```env
# Database
DATABASE_URL=file:./prisma/dev.db

# JWT Configuration
JWT_SECRET=your-secret-key
JWT_REFRESH_SECRET=your-refresh-secret
JWT_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# Square Payment Integration
SQUARE_API_KEY=your_square_api_key
SQUARE_LOCATION_ID=your_square_location_id
SQUARE_WEBHOOK_SIGNATURE_KEY=your_square_webhook_key

# Email (optional)
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=your-email@example.com
SMTP_PASSWORD=your-password
FROM_EMAIL=noreply@sweepstakes.com

# Application
NODE_ENV=development
APP_NAME=SweepStakes Casino
APP_URL=http://localhost:5173
API_URL=http://localhost:8080

# Security
BCRYPT_ROUNDS=10
CSRF_SECRET=your-csrf-secret

# Admin Defaults
ADMIN_EMAIL=admin@sweepstakes.com
ADMIN_PASSWORD=change-me-immediately
INIT_KEY=admin  # Used for /api/init/setup endpoint
```

## Database Initialization

The platform includes an initialization endpoint that sets up:
- Platform settings (bonuses, redemption thresholds)
- Game RTP configurations
- Admin user account
- Example promo codes

**First time setup** (after deployment):
```bash
curl -X POST https://your-app.com/api/init/setup \
  -H "x-init-key: admin" \
  -H "Content-Type: application/json"
```

Check status:
```bash
curl https://your-app.com/api/init/status
```

## API Endpoints

### Authentication
- `POST /api/auth/signup` - Create account
- `POST /api/auth/login` - Login
- `POST /api/auth/refresh` - Refresh access token
- `GET /api/auth/me` - Get current user

### Games
- `POST /api/games/spin` - Play game spin
- `GET /api/games/history` - Get game history
- `GET /api/games/config` - Get game configurations (public)

### Wallet
- `GET /api/wallet/balance` - Get user wallet balances
- `GET /api/wallet/history` - Get transaction history

### Bonuses
- `POST /api/bonuses/daily/claim` - Claim daily bonus
- `POST /api/bonuses/promo-code/redeem` - Redeem promo code
- `GET /api/bonuses/referral/link` - Get referral link
- `GET /api/bonuses/referral/history` - Get referral history

### Redemption
- `POST /api/redemption/request` - Request sweeps coin redemption
- `GET /api/redemption/status/:id` - Get redemption status
- `GET /api/redemption/history` - Get redemption history
- `POST /api/redemption/admin/approve` - Approve/reject redemption (admin)

### Admin Dashboard
- `GET /api/admin/dashboard/metrics` - Get dashboard metrics
- `GET /api/admin/users` - List users
- `POST /api/admin/users/:userId/restrict` - Restrict user
- `POST /api/admin/transactions/manual` - Manual credit/debit
- `GET /api/admin/payments` - Payment logs
- `POST /api/admin/rtp/adjust` - Adjust game RTP
- `GET /api/admin/logs` - Admin action logs

## Development

### Commands

```bash
pnpm dev          # Start development server
pnpm build        # Production build
pnpm start        # Start production server
pnpm typecheck    # TypeScript validation
pnpm test         # Run tests
pnpm format.fix   # Format code
pnpm seed         # Run database seed (development)
```

### Database Migrations

```bash
# Create migration
pnpm prisma migrate dev --name migration_name

# View database
pnpm prisma studio

# Reset database (dev only)
pnpm prisma migrate reset
```

## Deployment

### Docker

A `Dockerfile` and `docker-compose.yml` are included for containerized deployment.

```bash
docker-compose up --build
```

### Netlify

The platform is ready for Netlify Functions deployment. Configuration in `netlify.toml`.

```bash
netlify deploy --prod
```

### Vercel

Ready for Vercel deployment with serverless functions.

```bash
vercel deploy --prod
```

### Self-Hosted

1. Build the app: `pnpm build`
2. Deploy `dist/` folder (frontend)
3. Deploy Node server: `node dist/server/node-build.mjs`
4. Set environment variables in production
5. Ensure SQLite database file is persistent
6. Set up SSL/TLS certificates

## Security Considerations

### Pre-Production Checklist
- [ ] Change all default secrets in `.env`
- [ ] Enable HTTPS only
- [ ] Configure CORS properly
- [ ] Set up rate limiting in reverse proxy
- [ ] Enable database backups
- [ ] Configure payment webhook signatures
- [ ] Set up fraud monitoring
- [ ] Enable admin action logging review
- [ ] Configure geolocation restrictions
- [ ] Set up email verification
- [ ] Implement 2FA for admin accounts

### Security Features Implemented
- ✅ JWT with refresh token rotation
- ✅ Password hashing with bcrypt
- ✅ Immutable audit logs
- ✅ Atomic database transactions
- ✅ Input validation via Zod
- ✅ Admin-only access controls
- ✅ Session token management
- ✅ Brute force protection structure

### Legal/Compliance
- Sweepstakes-specific dual currency system
- Mail-in entry system ready for implementation
- Terms of Service page structure
- Sweepstakes Rules page structure
- Responsible Gaming page structure
- Complete audit trail for all transactions
- KYC integration points

## Testing

```bash
# Run all tests
pnpm test

# Run specific test file
pnpm vitest server/utils/auth.ts

# Watch mode
pnpm vitest --watch
```

## Troubleshooting

### Database Connection Issues
- Verify `DATABASE_URL` in `.env`
- Ensure `prisma/dev.db` is writable
- Run migrations: `pnpm prisma migrate dev`

### Auth Issues
- Clear browser localStorage
- Verify `JWT_SECRET` is set
- Check token expiry times in `.env`

### Game Logic Issues
- Clear game cache
- Verify RTP configuration in database
- Check game session status

## License

Commercial - SweepStakes Platform

## Support

For issues, questions, or deployment help, refer to the documentation or contact the development team.

---

**Note**: This is a production-ready template. All default credentials and secrets must be changed before deploying to production.

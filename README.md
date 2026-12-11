This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

Use Node.js 22.12 or newer within the 22 release line for local development. With nvm, run `nvm install` once if Node.js 22 is missing or outdated, then select the project's version and start the development server.

```bash
nvm use
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Partner rewards

Apply the Prisma migrations to the target database with `npx prisma migrate deploy`. Set `PARTNER_COUPON_EUR_PER_USD` to GGBA's approved EUR-per-USD settlement rate before activating memberships. The agent payment page uses that rate to show and apply the EUR value of the $10 coupon.

Approved agents request memberships in **Rewards**. Staff verify the USD payment separately and confirm it in **Partner Rewards** to issue coupons. Staff also use **Partner Rewards** to mark XP redemptions fulfilled after delivery.

## Passport and identity document OCR

Set `GEMINI_API_KEY` in the server environment using a billing-enabled Gemini project approved to process identity documents. Set `OCR_ENABLED=true` to enable assessments. `GEMINI_OCR_MODEL` can override the default `gemini-3.5-flash-lite`.

New private passport and ID uploads are queued automatically. The existing Netlify schedule runs the OCR worker every minute using `CRON_SECRET`. Staff can view the findings or request an assessment of an older upload in the application and agent document screens. The portal stores scan readability and expiry findings for manual verification.

## Institution portal

In **Admin → Organizations**, create an institution and add its staff by verified account email. Staff use **Institution sign-in** on the login screen to manage courses and review assigned student applications.

In an admin application, use **Application Assignments** to choose the institution and select the private documents to share, including the submitted form PDF when needed. Institution staff can post progress, request information, or record an admission decision. Their updates appear on the assignment for GGBA staff.

## Agent reminders

Netlify checks reminders daily at 03:00 UTC. The default schedule sends incomplete registration or KYC reminders every two days, checks for inactivity after 21 days since sign-up or last login, and checks for unresolved applications, documents or assigned actions after three days without progress.

Set `CRON_SECRET` and the SMTP settings in the deployed environment. WhatsApp also needs `WHATSAPP_ENABLED=true`, approved utility templates for the three reminder rules, and agent opt-in. The protected reminder endpoint accepts `dryRun=1` for testing eligibility without sending or queueing messages.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

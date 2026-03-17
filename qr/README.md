# 🍽️ Mess QR Management System

A React-based web application for managing mess worker operations, student QR registrations, meal scanning, and balance recharges. Built using React and Vite.

## ✨ Features

- **Worker Authentication**: Secure login portal for mess workers.
- **Student Registration**: Register students, assign starting balances, and automatically send a generated QR code to their email.
- **QR Code Scanning**: Built-in camera scanner to quickly scan a student's QR code at the mess counter.
- **Meal Verification**: Process meal deductions (Day Scholar / Extra Messing) securely.
- **Balance Recharge**: Scan a student's QR code to instantly pull up their profile and recharge their balance.
- **Update QR**: Generate and email a new QR code (e.g., if a student loses their phone), invalidating the old one.

## 🚀 Tech Stack

- **Frontend**: React.js, Vite
- **QR Scanning**: `html5-qrcode`
- **Backend/API**: Wix Velo (HTTP Functions) & Google Apps Script
- **Email Service**: Brevo API

## 🛠️ Installation & Setup

1. **Clone the repository** (if you haven't already):
   ```bash
   git clone <your-github-repo-url>
   cd "Mess QR/qr"
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure API Endpoints**:
   Ensure your Wix API endpoints are properly set in `src/config/api.js`.

4. **Run the development server**:
   ```bash
   npm run dev
   ```

5. **Build for production**:
   ```bash
   npm run build
   ```

## 🔒 Environment Requirements

To use all features, ensure your Wix Backend has the following secrets configured:
- `APPS_SCRIPT_URL`
- `BREVO_API_KEY`
- `SENDER_EMAIL`
- `WORKER_ID`
- `WORKER_PASSWORD`
# MedQR – Digital Prescription and Pharmacy Network

MedQR is a personal software project designed to make prescription management easier through a digital platform connecting patients and pharmacies.

The application provides a patient portal where users can view their prescription records and access QR codes associated with their prescriptions.

## Features

- Patient dashboard
- Patient registration and authentication
- Prescription management
- Digital prescription QR codes
- Pharmacy dashboard
- Prescription records and status tracking
- Supabase integration

## Technology Stack

- React.js
- Vite
- JavaScript
- CSS
- Supabase
- QR Code integration

## Project Structure

```text
MedQR/
├── public/
├── src/
│   ├── assets/
│   ├── lib/
│   ├── pages/
│   │   ├── auth/
│   │   ├── onboarding/
│   │   ├── patients_dashboard/
│   │   ├── pharmacy_dashboard/
│   │   ├── prescription_dashboard/
│   │   └── qr_dashboard/
│   ├── supabase/
│   ├── App.jsx
│   ├── App.css
│   ├── index.css
│   └── main.jsx
├── .gitignore
├── package.json
├── package-lock.json
├── vite.config.js
└── README.md
```

## Getting Started

### Prerequisites

- Node.js
- npm
- Supabase project

### Installation

Clone the repository:

```bash
git clone https://github.com/cyrose22/medqr.git
```

Navigate to the project directory:

```bash
cd medqr
```

Install dependencies:

```bash
npm install
```

### Environment Variables

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

Use your own Supabase project credentials. Never commit your `.env` file.

### Run Locally

```bash
npm run dev
```

To make the development server accessible on your local network:

```bash
npm run dev -- --host 0.0.0.0
```

## Cloudflare Tunnel (Optional)

To temporarily expose your local development server:

Navigate to your Cloudflare Tunnel installation directory:

```powershell
cd "C:\Program Files (x86)\cloudflared"
```

Start the tunnel:

```powershell
.\cloudflared.exe tunnel --url http://localhost:5173
```

Cloudflare will generate a temporary public URL.

**Note:** This is intended for development and testing, not production hosting. Do not expose real patient information or production credentials through a development tunnel.

## Project Status

Personal project – actively under development.

## Author

Cyrus Preglo

GitHub: https://github.com/cyrose22
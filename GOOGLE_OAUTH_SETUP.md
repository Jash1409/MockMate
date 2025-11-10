# Google OAuth Setup Guide

To enable real Google Sign-in/Sign-up functionality, you need to set up Google OAuth credentials.

## Step 1: Create Google Cloud Project

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable the Google+ API

## Step 2: Configure OAuth Consent Screen

1. Go to **APIs & Services** > **OAuth consent screen**
2. Choose **External** user type
3. Fill in required information:
   - App name: MockMate
   - User support email: your-email@gmail.com
   - Developer contact: your-email@gmail.com
4. Add scopes: `email`, `profile`, `openid`
5. Add test users (your email) if in testing mode

## Step 3: Create OAuth 2.0 Credentials

1. Go to **APIs & Services** > **Credentials**
2. Click **Create Credentials** > **OAuth 2.0 Client IDs**
3. Choose **Web application**
4. Add authorized origins:
   - `http://localhost:3000`
   - `http://127.0.0.1:3000`
5. Add authorized redirect URIs:
   - `http://localhost:3000`
   - `http://127.0.0.1:3000`
6. Copy the **Client ID**

## Step 4: Update Configuration

### Update signup.html:
Replace `YOUR_GOOGLE_CLIENT_ID` with your actual Client ID in two places:
```html
data-client_id="YOUR_GOOGLE_CLIENT_ID"
```

### Update server.js:
Set environment variable:
```bash
$env:GOOGLE_CLIENT_ID="your-actual-client-id"
```

### Update JavaScript in signup.html:
Replace `YOUR_GOOGLE_CLIENT_ID` with your actual Client ID:
```javascript
const GOOGLE_CLIENT_ID = 'your-actual-client-id';
```

## Step 5: Restart Server

```bash
node server.js
```

## Testing

1. Go to `http://localhost:3000/signup.html`
2. Click "Sign up with Google" or "Sign in with Google"
3. You should see Google's account selection popup
4. Select your account and authorize the app
5. You'll be redirected to the main page

## Troubleshooting

- Make sure the Client ID is correct in all three places
- Ensure authorized origins include your localhost URLs
- Check that OAuth consent screen is properly configured
- Verify that Google+ API is enabled
- Make sure you're using the correct Google account for testing

## Security Notes

- Never commit your Client ID to version control
- Use environment variables for production
- Regularly rotate your OAuth credentials
- Monitor OAuth usage in Google Cloud Console








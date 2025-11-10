# Email Setup for Password Reset

To enable the forgot password functionality, you need to configure email settings.

## Gmail Setup

1. **Enable 2-Factor Authentication** on your Gmail account
2. **Generate App Password**:
   - Go to Google Account settings
   - Security > 2-Step Verification (must be enabled)
   - App passwords > Generate app password
   - Select "Mail" and "Other (custom name)"
   - Enter "MockMate" as the name
   - Copy the 16-character password

3. **Set Environment Variables**:
   ```bash
   # Windows PowerShell
   $env:EMAIL_USER="your-email@gmail.com"
   $env:EMAIL_PASS="your-16-character-app-password"
   
   # Or create a .env file (if using dotenv package)
   EMAIL_USER=your-email@gmail.com
   EMAIL_PASS=your-16-character-app-password
   ```

4. **Restart the server** after setting the environment variables

## Testing

1. Go to the signup page
2. Click "Forgot your password?"
3. Enter your email address
4. Check your Gmail for the OTP
5. Enter the OTP and reset your password

## Troubleshooting

- Make sure 2FA is enabled on your Gmail account
- Use the App Password, not your regular Gmail password
- Check that the email address is correct
- Ensure the server is restarted after setting environment variables








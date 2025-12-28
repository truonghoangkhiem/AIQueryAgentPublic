# Security Policy

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 1.0.x   | :white_check_mark: |

## Reporting Security Vulnerabilities

If you discover a security vulnerability, please report it by emailing [security@example.com] instead of creating a public issue.

Include the following information:
- Description of the vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

## Security Best Practices

### Environment Variables
- **Never commit** `.env` files or any files containing API keys
- Use `.env.example` as templates
- Rotate API keys regularly
- Use different API keys for development and production

### API Keys
- **OpenRouter API Key**: Keep this secure and never expose in client-side code
- **Convex URL**: While not as sensitive, avoid exposing in public repositories without proper security measures

### File Uploads
- The system processes PDF and PowerPoint files
- Uploaded files are temporarily processed and should not contain sensitive information
- Files are processed using VLM (Vision Language Model) which may send data to external APIs

### Cache Security
- Cache directories may contain processed content from uploaded documents
- Ensure cache directories are included in `.gitignore`
- Regularly clear cache in production environments

### Development Security
- Never use production API keys in development
- Use local development environment variables
- Avoid committing any test files containing real data

## Data Privacy

### Uploaded Documents
- Documents are processed by AI models which may involve external API calls
- Ensure compliance with your organization's data privacy policies
- Do not upload confidential or sensitive documents

### Generated Content
- Exam content is cached locally and may be stored in Convex backend
- Review data retention policies for your use case

## Deployment Security

### Backend Deployment
- Use HTTPS in production
- Set up proper CORS policies
- Use environment variables for all sensitive configuration
- Enable logging and monitoring

### Frontend Deployment
- Use HTTPS
- Set proper Content Security Policy headers
- Validate all user inputs
- Use proper error handling to avoid information disclosure

## Security Updates

This project depends on various third-party packages. Regularly update dependencies to get security patches:

```bash
# Backend
cd backend
pip-audit
pip install --upgrade -r requirements.txt

# Frontend  
cd frontend
npm audit
npm update
```

## Contact

For security-related questions or concerns, please contact:
- GitHub Issues (for non-sensitive questions)
- Email: [your-email@example.com] (for sensitive security matters)

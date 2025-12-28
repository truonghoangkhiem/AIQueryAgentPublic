# Contributing to AIQueryAgent

Thank you for your interest in contributing to AIQueryAgent! This document provides guidelines and information for contributors.

## 🚀 Getting Started

### Prerequisites
- Python 3.11+
- Node.js 18+
- Git
- OpenRouter API key
- Convex account (for backend services)

### Development Setup
1. Fork the repository
2. Clone your fork: `git clone https://github.com/your-username/AIQueryAgent.git`
3. Run the setup script: `./setup.sh`
4. Configure your environment variables (see .env.example files)

## 📋 Development Workflow

### Branch Naming
- `feature/your-feature-name` - New features
- `fix/issue-description` - Bug fixes
- `docs/documentation-update` - Documentation changes
- `refactor/component-name` - Code refactoring

### Commit Messages
Follow conventional commit format:
```
type(scope): description

feat(backend): add PDF processing caching
fix(frontend): resolve file upload validation
docs(readme): update installation instructions
```

### Pull Request Process
1. Create a feature branch from `main`
2. Make your changes
3. Test your changes thoroughly
4. Update documentation if needed
5. Submit a pull request with clear description

## 🧪 Testing

### Backend Testing
```bash
cd backend
python test_complete_workflow.py
python test_production_workflow.py
```

### Frontend Testing
```bash
cd frontend
npm test
npm run lint
```

### Manual Testing
1. Test file upload functionality
2. Test exam generation with different configurations
3. Test export features (DOCX, PDF, Markdown)
4. Test error handling

## 🏗️ Architecture Overview

### Backend (Python/FastAPI)
- **Services**: Business logic and AI integrations
- **Agents**: Specialized AI agents for different tasks
- **API Routes**: RESTful endpoints and streaming APIs
- **Caching**: VLM and LaTeX caching systems

### Frontend (Next.js/React)
- **Pages**: Main application pages
- **Components**: Reusable UI components
- **Convex Integration**: Backend-as-a-service functions
- **State Management**: React hooks and context

## 🎯 Areas for Contribution

### High Priority
- [ ] Additional export formats (Excel, CSV)
- [ ] Improved error handling and user feedback
- [ ] Performance optimizations
- [ ] Unit test coverage increase
- [ ] UI/UX improvements

### Medium Priority
- [ ] Multi-language support
- [ ] Question bank management
- [ ] Exam analytics and insights
- [ ] Batch processing capabilities
- [ ] Integration with LMS platforms

### Low Priority
- [ ] Mobile responsive improvements
- [ ] Dark mode support
- [ ] Keyboard shortcuts
- [ ] Advanced AI model configurations

## 🐛 Bug Reports

When reporting bugs, please include:
- Operating system and version
- Python/Node.js versions
- Steps to reproduce
- Expected vs actual behavior
- Error messages or logs
- Screenshots (if applicable)

### Bug Report Template
```markdown
**Describe the bug**
A clear description of what the bug is.

**To Reproduce**
Steps to reproduce the behavior:
1. Go to '...'
2. Click on '....'
3. See error

**Expected behavior**
What you expected to happen.

**Environment:**
- OS: [e.g. Windows 10, macOS 12.0, Ubuntu 20.04]
- Python: [e.g. 3.11.0]
- Node.js: [e.g. 18.17.0]
- Browser: [e.g. Chrome 96.0]
```

## 💡 Feature Requests

Before submitting feature requests:
1. Check existing issues and discussions
2. Consider the scope and complexity
3. Think about backward compatibility
4. Provide clear use cases

### Feature Request Template
```markdown
**Is your feature request related to a problem?**
A clear description of what the problem is.

**Describe the solution you'd like**
A clear description of what you want to happen.

**Additional context**
Any other context about the feature request.
```

## 📚 Code Style

### Python (Backend)
- Follow PEP 8
- Use type hints
- Add docstrings for functions and classes
- Maximum line length: 100 characters

### TypeScript/JavaScript (Frontend)
- Use TypeScript for type safety
- Follow ESLint rules
- Use meaningful variable names
- Add JSDoc comments for complex functions

### General Guidelines
- Write self-documenting code
- Add comments for complex logic
- Keep functions small and focused
- Use meaningful commit messages

## 🔐 Security Considerations

- Never commit API keys or sensitive data
- Use environment variables for configuration
- Validate all user inputs
- Follow security best practices
- Report security vulnerabilities privately

## 📖 Documentation

When contributing:
- Update README.md if needed
- Add inline code comments
- Update API documentation
- Include examples for new features

## 🤝 Code Review Process

All contributions go through code review:
1. Automated checks (linting, testing)
2. Manual review by maintainers
3. Feedback and iteration
4. Approval and merge

### Review Criteria
- Code quality and style
- Test coverage
- Documentation
- Performance impact
- Security considerations

## 🏷️ Release Process

1. Features are merged to `main`
2. Version bumping follows semantic versioning
3. Releases are tagged and published
4. Changelog is updated

## 📞 Getting Help

- Check existing documentation
- Search through issues
- Ask questions in discussions
- Reach out to maintainers

## 📜 License

By contributing, you agree that your contributions will be licensed under the MIT License.

## 👥 Recognition

Contributors are recognized in:
- README.md acknowledgments
- Release notes
- GitHub contributors page

Thank you for contributing to AIQueryAgent! 🎉

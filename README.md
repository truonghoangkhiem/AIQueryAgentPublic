# AIQueryAgent - AI-Powered Intelligent Exam Generator

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Python](https://img.shields.io/badge/python-3.11+-blue.svg)
![Node.js](https://img.shields.io/badge/node.js-18+-green.svg)
![React](https://img.shields.io/badge/react-19.0-blue.svg)
![FastAPI](https://img.shields.io/badge/fastapi-0.115+-green.svg)

AIQueryAgent (AlphaO1) is an intelligent exam generation platform powered by advanced AI technology, enabling automatic creation of high-quality exams from PDF and PowerPoint documents. The system supports multiple question types, flexible customization, and exports exams in various formats.

## ✨ Key Features

### 🤖 Intelligent AI
- **Multi-format Processing**: Supports PDF and PowerPoint documents
- **VLM Content Analysis**: Uses Vision Language Models to understand images, diagrams, and mathematical formulas
- **Smart Extraction**: Automatically recognizes and categorizes academic content

### ⚡ Rapid Exam Generation
- **Automated Workflow**: From file upload to complete exam export in minutes
- **Real-time Streaming**: Monitor exam generation progress in real-time
- **Smart Caching**: Performance optimization with VLM and LaTeX caching systems

### ⚙️ Flexible Customization
- **Diverse Question Types**: Multiple choice, essay, short answer questions
- **Detailed Configuration**: Time limits, question count, score distribution, difficulty levels
- **Exam Focus**: Customize content by chapters and specific topics

### 📄 Multi-format Export
- **DOCX**: Complete Word files with professional formatting
- **PDF**: High-quality PDF export via LaTeX
- **Markdown**: Markdown format for other purposes

### 🎯 Exam Management
- **Convex Storage**: Secure cloud storage system
- **Cache Management**: Reuse previously analyzed content
- **Exam History**: Track and manage created exams

## 🏗️ System Architecture

### Backend (Python/FastAPI)
```
backend/
├── main.py                     # Main FastAPI application
├── requirements.txt            # Dependencies
├── prompts.py                  # AI prompts and configuration
├── services/                   # Business logic services
│   ├── pdf_processor.py        # PDF/PowerPoint processing
│   ├── vlm_service.py          # Vision Language Model
│   ├── latex_service.py        # LaTeX generation
│   ├── convex_exam_service.py  # Exam management
│   └── workflow_builder.py     # AI agent workflows
├── agents/                     # AI Agents
│   ├── extractor_agent.py      # Requirements extraction
│   ├── question_creator_agent.py # Question generation
│   ├── formatter_agent.py      # Exam formatting
│   └── analysis_agent.py       # Quality analysis
└── cache/                      # Cache storage
```

### Frontend (Next.js/React)
```
frontend/
├── app/                        # Next.js app router
│   ├── (root)/
│   │   ├── page.tsx            # Homepage
│   │   ├── chat/page.tsx       # Exam creation
│   │   └── exams/page.tsx      # Exam management
│   └── layout.tsx              # Common layout
├── components/                 # React components
│   ├── ui/                     # UI components
│   ├── ExtractedDataEditor.tsx # Extracted data editor
│   └── FileUpload.tsx          # Upload component
├── convex/                     # Convex backend functions
└── lib/                        # Utilities
```

## 🚀 Installation and Setup

### System Requirements
- **Python**: 3.11+
- **Node.js**: 18+
- **LaTeX**: TeX Live or MiKTeX (for PDF export)
- **API Keys**: OpenRouter API key

### 1. Clone Repository
```bash
git clone https://github.com/truonghoangkhiem/AIQueryAgent.git
cd AIQueryAgent
```

### 2. Backend Setup
```bash
cd backend
pip install -r requirements.txt
```

### 3. Frontend Setup
```bash
cd frontend
npm install
```

### 4. Environment Configuration

Create `.env` file in backend directory:
```env
OPENROUTER_API_KEY=your_openrouter_api_key
NEXT_PUBLIC_CONVEX_URL=https://your-convex-deployment.convex.cloud
```

Create `.env.local` file in frontend directory:
```env
NEXT_PUBLIC_CONVEX_URL=https://your-convex-deployment.convex.cloud
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

### 5. Run Application

**Backend:**
```bash
cd backend
python main.py
```

**Frontend:**
```bash
cd frontend
npm run dev
```

Access: http://localhost:3000

## 🔧 Advanced Configuration

### AI Models
Configure in `backend/services/config.py`:
```python
AI_CONFIG = {
    "DEFAULT_MODEL": "meta-llama/llama-3.1-70b-instruct",
    "ANALYSIS_MODEL": "meta-llama/llama-3.1-70b-instruct", 
    "VLM_MODEL": "gpt-4.1-mini",
}
```

### VLM Settings
```python
VLM_CONFIG = {
    "VLM_TEMPERATURE": 0,
    "VLM_MAX_TOKENS": 30000,
    "MAX_IMAGES_PER_PAGE": 2,
    "TILE_SIZE": (1280, 1280),
}
```

### Cache Management
```bash
# View cache statistics
GET /api/cache/stats

# Clear cache
DELETE /api/cache/clear
```

## 📝 Usage

### 1. Creating an Exam
1. Go to "Create Exam" page
2. Fill in basic information (institution, subject, duration...)
3. Upload documents (PDF/PowerPoint)
4. Configure questions (count, type, scores)
5. Click "Generate Exam"

### 2. AI Workflow
1. **Extractor Agent**: Extracts requirements from input
2. **Question Creator Agent**: Generates questions from content
3. **Analysis Agent**: Analyzes and evaluates quality
4. **Formatter Agent**: Formats final exam

### 3. Export Results
- **DOCX**: Direct download
- **PDF**: LaTeX conversion
- **Markdown**: Copy content

## 🔌 API Reference

### Generate Exam
```http
POST /api/generate-questions-unified
Content-Type: multipart/form-data

institution_name: string
subject_name: string
exam_duration: string
total_questions: string
files: File[]
step: "extract" | "generate"
```

### Cache Management
```http
GET /api/cache/stats          # Cache statistics
DELETE /api/cache/clear       # Clear cache
GET /api/vlm-cache/info      # VLM cache info
```

### Exam Management
```http
GET /api/exam-markdown/list           # List exams
GET /api/exam-markdown/{filename}     # Exam details
DELETE /api/exam-markdown/{filename}  # Delete exam
```

## 🧪 Testing

### Run Backend Tests
```bash
cd backend
python test_complete_workflow.py
python test_production_workflow.py
```

### Test Formatter Agent
```bash
cd formatter_agent_evaluation
python evaluation_pipeline.py
```

## 🛠️ Development

### Adding New AI Agent
1. Create file in `backend/services/agents/`
2. Implement agent logic
3. Add to workflow in `workflow_builder.py`
4. Update prompts in `prompts.py`

### Adding New Export Format
1. Create service in `backend/services/`
2. Add API endpoint in `main.py`
3. Update frontend UI

## 📊 Monitoring

### Backend Logs
```bash
tail -f backend/logs/cost_summary_*.json
```

### Convex Dashboard
- Function calls monitoring
- Storage usage tracking
- Error logs and debugging

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/new-feature`
3. Commit your changes: `git commit -m 'Add new feature'`
4. Push to the branch: `git push origin feature/new-feature`
5. Create a Pull Request

## 📄 License

This project is distributed under the [MIT License](LICENSE).

## 👨‍💻 Author

**Khiem Hoang Truong** - [@truonghoangkhiem](https://github.com/truonghoangkhiem)

## 🙏 Acknowledgments

- OpenRouter for AI model APIs
- Convex for backend-as-a-service
- LangChain for AI agent framework
- Next.js and React for frontend
- FastAPI for backend API

## 📞 Support

If you encounter issues or have questions:

1. Check [Issues](https://github.com/truonghoangkhiem/AIQueryAgent/issues)
2. Create a new issue with detailed description
3. Contact via GitHub

---

**⭐ If this project is helpful, please give it a Star!**

#!/bin/bash

# AIQueryAgent Setup Script
# This script helps you set up the development environment

echo "🚀 Setting up AIQueryAgent development environment..."

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed. Please install Python 3.11+ first."
    exit 1
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ first."
    exit 1
fi

# Check Python version
PYTHON_VERSION=$(python3 -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
echo "📍 Python version: $PYTHON_VERSION"

# Check Node.js version
NODE_VERSION=$(node --version)
echo "📍 Node.js version: $NODE_VERSION"

# Setup Backend
echo "🐍 Setting up Backend..."
cd backend

# Create virtual environment if it doesn't exist
if [ ! -d "venv" ]; then
    python3 -m venv venv
    echo "✅ Created Python virtual environment"
fi

# Activate virtual environment
source venv/bin/activate

# Install Python dependencies
pip install --upgrade pip
pip install -r requirements.txt
echo "✅ Installed Python dependencies"

# Create .env file if it doesn't exist
if [ ! -f ".env" ]; then
    cp .env.example .env
    echo "📝 Created .env file from template. Please edit it with your API keys."
fi

cd ..

# Setup Frontend
echo "⚛️ Setting up Frontend..."
cd frontend

# Install Node.js dependencies
npm install
echo "✅ Installed Node.js dependencies"

# Create .env.local file if it doesn't exist
if [ ! -f ".env.local" ]; then
    cp .env.example .env.local
    echo "📝 Created .env.local file from template. Please edit it with your configuration."
fi

cd ..

echo ""
echo "🎉 Setup completed successfully!"
echo ""
echo "📋 Next steps:"
echo "1. Edit backend/.env with your OpenRouter API key"
echo "2. Edit frontend/.env.local with your Convex URL"
echo "3. Set up your Convex backend (see README.md)"
echo ""
echo "🚀 To start the application:"
echo "Backend:  cd backend && source venv/bin/activate && python main.py"
echo "Frontend: cd frontend && npm run dev"
echo ""
echo "📖 For more information, see README.md"

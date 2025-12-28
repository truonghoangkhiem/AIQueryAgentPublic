// Helper to persist form data and files across validation errors
export interface FormPersistenceState {
  files: File[];
  uploadedFileIds: string[];
  filesUploaded: boolean;
  institutionName: string;
  subjectName: string;
  examDuration: string;
  examType: string;
  totalQuestions: string;
  numEssayQuestions: string;
  numMcqQuestions: string;
  numShortAnswerQuestions: string;
  examFocusDescription: string;
}

export const FORM_PERSISTENCE_KEY = 'aiquery_form_persistence';

export function saveFormState(state: FormPersistenceState) {
  try {
    // Only save form data, not files (they're already in Convex)
    const persistData = {
      uploadedFileIds: state.uploadedFileIds,
      filesUploaded: state.filesUploaded,
      fileNames: state.files.map(f => f.name), // Save names for reference
      institutionName: state.institutionName,
      subjectName: state.subjectName,
      examDuration: state.examDuration,
      examType: state.examType,
      totalQuestions: state.totalQuestions,
      numEssayQuestions: state.numEssayQuestions,
      numMcqQuestions: state.numMcqQuestions,
      numShortAnswerQuestions: state.numShortAnswerQuestions,
      examFocusDescription: state.examFocusDescription,
      timestamp: Date.now()
    };
    
    localStorage.setItem(FORM_PERSISTENCE_KEY, JSON.stringify(persistData));
    console.log('📝 Form state saved to localStorage');
  } catch (error) {
    console.warn('Failed to save form state:', error);
  }
}

export function loadFormState(): Partial<FormPersistenceState> | null {
  try {
    const stored = localStorage.getItem(FORM_PERSISTENCE_KEY);
    if (!stored) return null;
    
    const data = JSON.parse(stored);
    
    // Check if data is not too old (24 hours)
    const maxAge = 24 * 60 * 60 * 1000;
    if (Date.now() - data.timestamp > maxAge) {
      clearFormState();
      return null;
    }
    
    console.log('📖 Form state loaded from localStorage');
    return data;
  } catch (error) {
    console.warn('Failed to load form state:', error);
    return null;
  }
}

export function clearFormState() {
  try {
    localStorage.removeItem(FORM_PERSISTENCE_KEY);
    console.log('🗑️ Form state cleared from localStorage');
  } catch (error) {
    console.warn('Failed to clear form state:', error);
  }
}

export function shouldShowFileRecoveryPrompt(currentFiles: File[], storedState: any): boolean {
  if (!storedState || !storedState.filesUploaded || !storedState.uploadedFileIds?.length) {
    return false;
  }
  
  // Show recovery prompt if no current files but we have stored file IDs
  return currentFiles.length === 0 && storedState.uploadedFileIds.length > 0;
}
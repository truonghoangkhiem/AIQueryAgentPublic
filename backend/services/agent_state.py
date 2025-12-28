import operator  # <--- THÊM DÒNG NÀY
from typing import Annotated, TypedDict, List, Dict, Any
from langchain_core.messages import BaseMessage

class AgentState(TypedDict):
    messages: Annotated[List[BaseMessage], operator.add]
    sender: str
    extracted_keywords: Dict[str, Any]
    question_content: str
    analysis_result: str
    iteration_count: int
    is_completed: bool
    pdf_content: str
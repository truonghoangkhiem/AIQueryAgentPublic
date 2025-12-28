# backend/services/vlm_langchain.py

import base64
import asyncio
from io import BytesIO
from typing import List, Dict, Any, Optional, Union
from PIL import Image

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import BaseMessage, HumanMessage, AIMessage
from langchain_core.outputs import ChatResult, ChatGeneration
from langchain_core.callbacks.manager import CallbackManagerForLLMRun, AsyncCallbackManagerForLLMRun
from langchain_openai import ChatOpenAI
from langchain_core.runnables import RunnableConfig

from services.config import VLM_CONFIG, AI_CONFIG


class VLMLangChain(BaseChatModel):
    """
    LangChain-compatible VLM (Vision Language Model) wrapper
    Provides standardized interface for vision tasks with caching and cost tracking
    """
    
    def __init__(
        self,
        model_name: str = None,
        temperature: float = None,
        max_tokens: int = None,
        api_key: str = None,
        enable_json_mode: bool = None,
        **kwargs
    ):
        # Initialize parent class first
        super().__init__(**kwargs)
        
        # Store config in private attributes after super init  
        self._model_name = model_name or VLM_CONFIG["VLM_MODEL"]
        self._temperature = temperature if temperature is not None else VLM_CONFIG["VLM_TEMPERATURE"]
        self._max_tokens = max_tokens or VLM_CONFIG["VLM_MAX_TOKENS"]
        self._api_key = api_key or AI_CONFIG["OPENAI_API_KEY"]
        self._enable_json_mode = enable_json_mode if enable_json_mode is not None else VLM_CONFIG["VLM_JSON_MODE"]
        
        if not self._api_key:
            raise ValueError("OpenAI API key is required for VLM operations")
        
        # Initialize underlying ChatOpenAI client
        self._init_client()
    
    def _init_client(self):
        """Initialize the underlying ChatOpenAI client"""
        client_kwargs = {
            "model": self._model_name,
            "temperature": self._temperature,
            "max_tokens": self._max_tokens,
            "api_key": self._api_key,
        }
        
        if self._enable_json_mode:
            client_kwargs["model_kwargs"] = {"response_format": {"type": "json_object"}}
        
        self._client = ChatOpenAI(**client_kwargs)
    
    @property
    def _llm_type(self) -> str:
        """Return identifier of llm type."""
        return "vlm_langchain"
    
    def _generate(
        self,
        messages: List[BaseMessage],
        stop: Optional[List[str]] = None,
        run_manager: Optional[CallbackManagerForLLMRun] = None,
        **kwargs: Any,
    ) -> ChatResult:
        """Generate response - synchronous version"""
        # For now, VLM is primarily async, so we'll run the async version
        import asyncio
        return asyncio.run(self._agenerate(messages, stop, None, **kwargs))
    
    async def _agenerate(
        self,
        messages: List[BaseMessage],
        stop: Optional[List[str]] = None,
        run_manager: Optional[AsyncCallbackManagerForLLMRun] = None,
        **kwargs: Any,
    ) -> ChatResult:
        """Generate response - asynchronous version"""
        
        # Extract image content and text from messages
        text_content = ""
        image_data = []
        
        for message in messages:
            if isinstance(message, HumanMessage):
                if isinstance(message.content, str):
                    text_content += message.content + "\n"
                elif isinstance(message.content, list):
                    # Handle multi-modal content
                    for content_item in message.content:
                        if isinstance(content_item, dict):
                            if content_item.get("type") == "text":
                                text_content += content_item.get("text", "") + "\n"
                            elif content_item.get("type") == "image_url":
                                image_url = content_item.get("image_url", {}).get("url", "")
                                if image_url:
                                    image_data.append(image_url)
        
        # VLM-level caching disabled to only use PDF-level caching
        # This ensures we only cache complete PDF results, not individual slide calls
        
        # Call the underlying ChatOpenAI client directly
        try:
            result = await self._client._agenerate(messages, stop, run_manager, **kwargs)
            return result
            
        except Exception as e:
            print(f"❌ VLM generation error: {e}")
            raise
    
    @classmethod
    def create_multimodal_message(
        cls,
        text: str,
        images: List[Union[str, bytes, Image.Image]],
        image_detail: str = "high"
    ) -> HumanMessage:
        """
        Create a multimodal message with text and images
        
        Args:
            text: Text content
            images: List of images (base64 strings, bytes, or PIL Images)
            image_detail: Detail level for image processing ("low", "high", or "auto")
        
        Returns:
            HumanMessage with multimodal content
        """
        content = [{"type": "text", "text": text}]
        
        for img in images:
            if isinstance(img, str):
                # Assume it's already a data URL or base64
                if img.startswith("data:"):
                    url = img
                else:
                    url = f"data:image/jpeg;base64,{img}"
            elif isinstance(img, bytes):
                # Convert bytes to base64
                b64_string = base64.b64encode(img).decode()
                url = f"data:image/jpeg;base64,{b64_string}"
            elif isinstance(img, Image.Image):
                # Convert PIL Image to base64
                buffer = BytesIO()
                img.save(buffer, format="JPEG")
                b64_string = base64.b64encode(buffer.getvalue()).decode()
                url = f"data:image/jpeg;base64,{b64_string}"
            else:
                raise ValueError(f"Unsupported image type: {type(img)}")
            
            content.append({
                "type": "image_url",
                "image_url": {
                    "url": url,
                    "detail": image_detail
                }
            })
        
        return HumanMessage(content=content)
    
    def create_vlm_chain(
        self,
        custom_prompt: str = None,
        enable_structured_output: bool = True
    ):
        """
        Create a VLM processing chain using the optimized VLM_PROMPT
        
        Args:
            custom_prompt: Optional custom prompt (defaults to VLM_CONFIG["VLM_PROMPT"])
            enable_structured_output: Whether to enable structured JSON output
        
        Returns:
            Runnable chain for VLM processing
        """
        from langchain_core.output_parsers import JsonOutputParser
        
        # Use the optimized VLM_PROMPT from config unless custom provided
        prompt_text = custom_prompt or VLM_CONFIG["VLM_PROMPT"]
        
        # Create chain - VLM_PROMPT is already complete, just pass it directly
        if enable_structured_output and self._enable_json_mode:
            # Chain with JSON parser for structured output
            parser = JsonOutputParser()
            chain = self | parser
        else:
            # Simple chain without parser
            chain = self
        
        return chain
    
    async def process_images_batch(
        self,
        images: List[Union[str, bytes, Image.Image]],
        prompt: str = None,
        batch_size: int = None,
        max_retries: int = None
    ) -> List[str]:
        """
        Process multiple images in batches
        
        Args:
            images: List of images to process
            prompt: Text prompt for processing (defaults to VLM_CONFIG prompt)
            batch_size: Size of each batch (defaults to VLM_CONFIG batch size)
            max_retries: Maximum retries per batch (defaults to VLM_CONFIG max retries)
        
        Returns:
            List of processing results for each image
        """
        if prompt is None:
            prompt = VLM_CONFIG["VLM_PROMPT"]
        
        if batch_size is None:
            batch_size = VLM_CONFIG.get("BATCH_SIZE", 10)
        
        if max_retries is None:
            max_retries = VLM_CONFIG.get("MAX_RETRIES", 3)
        
        results = []
        
        # Process in batches
        for i in range(0, len(images), batch_size):
            batch = images[i:i + batch_size]
            print(f"🔄 Processing VLM batch {i//batch_size + 1}: {len(batch)} images")
            
            batch_results = []
            for img in batch:
                # Create multimodal message
                message = self.create_multimodal_message(prompt, [img])
                
                # Retry logic
                for attempt in range(max_retries):
                    try:
                        result = await self._agenerate([message])
                        response = result.generations[0].message.content
                        batch_results.append(response)
                        break
                    except Exception as e:
                        if attempt == max_retries - 1:
                            print(f"❌ Failed to process image after {max_retries} attempts: {e}")
                            batch_results.append(f"Error: {str(e)}")
                        else:
                            wait_time = VLM_CONFIG.get("RETRY_DELAY_SECONDS", 2) * (attempt + 1)
                            print(f"⚠️ Attempt {attempt + 1} failed, retrying in {wait_time}s...")
                            await asyncio.sleep(wait_time)
            
            results.extend(batch_results)
            
            # Rate limiting between batches
            if i + batch_size < len(images):
                delay = VLM_CONFIG.get("RATE_LIMIT_DELAY", 1)
                await asyncio.sleep(delay)
        
        return results


# Factory function for easy instantiation
def create_vlm_langchain(
    model_name: str = None,
    temperature: float = None,
    max_tokens: int = None,
    enable_cache: bool = True,
    enable_json_mode: bool = None,
    **kwargs
) -> VLMLangChain:
    """
    Factory function to create VLMLangChain instance with sensible defaults
    
    Args:
        model_name: VLM model name (defaults to config)
        temperature: Generation temperature (defaults to config)
        max_tokens: Maximum tokens (defaults to config)
        enable_cache: Whether to enable caching (default: True)
        enable_json_mode: Whether to enable JSON mode (defaults to config)
        **kwargs: Additional arguments passed to VLMLangChain
    
    Returns:
        Configured VLMLangChain instance
    """
    return VLMLangChain(
        model_name=model_name,
        temperature=temperature,
        max_tokens=max_tokens,
        enable_cache=enable_cache,
        enable_json_mode=enable_json_mode,
        **kwargs
    )


# Note: default_vlm instance can be created when needed
# default_vlm = create_vlm_langchain()
# backend/services/vlm_service.py

import asyncio
from typing import List, Dict, Any, Optional, Union
from PIL import Image
import json

from services.vlm_langchain import create_vlm_langchain, VLMLangChain
from services.config import VLM_CONFIG
from services.vlm_cache import vlm_file_cache


class VLMService:
    """
    High-level service for Vision Language Model operations
    Provides easy-to-use methods for common VLM tasks using LangChain framework
    """
    
    def __init__(self, vlm_client: Optional[VLMLangChain] = None):
        """
        Initialize VLM service
        
        Args:
            vlm_client: Optional VLMLangChain instance (creates default if None)
        """
        self.vlm = vlm_client or create_vlm_langchain()
        self.semaphore = asyncio.Semaphore(VLM_CONFIG.get("MAX_CONCURRENCY", 6))
    
    async def analyze_single_image(
        self,
        image: Union[str, bytes, Image.Image],
        prompt: str = None,
        structured_output: bool = True
    ) -> Union[Dict[str, Any], str]:
        """
        Analyze a single image with VLM
        
        Args:
            image: Image to analyze (base64 string, bytes, or PIL Image)
            prompt: Custom prompt (uses default VLM prompt if None)
            structured_output: Whether to return structured JSON output
        
        Returns:
            Analysis result (dict if structured_output=True, string otherwise)
        """
        async with self.semaphore:
            if prompt is None:
                prompt = VLM_CONFIG["VLM_PROMPT"]
            
            # Create multimodal message
            message = self.vlm.create_multimodal_message(prompt, [image])
            
            try:
                result = await self.vlm._agenerate([message])
                response = result.generations[0].message.content
                
                if structured_output:
                    try:
                        return json.loads(response)
                    except json.JSONDecodeError:
                        print("⚠️ VLM response is not valid JSON, returning as string")
                        return response
                
                return response
                
            except Exception as e:
                print(f"❌ Error analyzing image: {e}")
                raise
    
    async def analyze_images_batch(
        self,
        images: List[Union[str, bytes, Image.Image]],
        prompt: str = None,
        batch_size: int = None,
        structured_output: bool = True
    ) -> List[Union[Dict[str, Any], str]]:
        """
        Analyze multiple images in batches
        
        Args:
            images: List of images to analyze
            prompt: Custom prompt (uses default VLM prompt if None)
            batch_size: Batch size (uses config default if None)
            structured_output: Whether to return structured JSON output
        
        Returns:
            List of analysis results
        """
        if prompt is None:
            prompt = VLM_CONFIG["VLM_PROMPT"]
        
        if batch_size is None:
            batch_size = VLM_CONFIG.get("BATCH_SIZE", 10)
        
        print(f"🔄 Starting VLM batch analysis: {len(images)} images, batch size: {batch_size}")
        
        results = []
        
        # Process in batches to respect rate limits
        for i in range(0, len(images), batch_size):
            batch = images[i:i + batch_size]
            batch_num = i // batch_size + 1
            print(f"📦 Processing batch {batch_num}: {len(batch)} images")
            
            # Process batch concurrently
            batch_tasks = []
            for img in batch:
                task = self.analyze_single_image(img, prompt, structured_output)
                batch_tasks.append(task)
            
            batch_results = await asyncio.gather(*batch_tasks, return_exceptions=True)
            
            # Handle results and exceptions
            for j, result in enumerate(batch_results):
                if isinstance(result, Exception):
                    print(f"❌ Error processing image {i + j + 1}: {result}")
                    results.append({"error": str(result)})
                else:
                    results.append(result)
            
            # Rate limiting between batches
            if i + batch_size < len(images):
                delay = VLM_CONFIG.get("RATE_LIMIT_DELAY", 1)
                print(f"⏸️ Waiting {delay}s before next batch...")
                await asyncio.sleep(delay)
        
        print(f"✅ VLM batch analysis completed: {len(results)} results")
        return results
    
    async def extract_text_from_image(
        self,
        image: Union[str, bytes, Image.Image],
        language: str = "auto"
    ) -> str:
        """
        Extract text from image using VLM
        
        Args:
            image: Image to extract text from
            language: Target language ("auto", "en", "vi", etc.)
        
        Returns:
            Extracted text
        """
        prompt = f"""
        Extract all visible text from this image. 
        Preserve the original formatting and structure as much as possible.
        Language preference: {language}
        
        Return only the extracted text, no additional commentary.
        """
        
        result = await self.analyze_single_image(image, prompt, structured_output=False)
        return result
    
    async def describe_image_content(
        self,
        image: Union[str, bytes, Image.Image],
        focus: str = "general"
    ) -> str:
        """
        Get descriptive analysis of image content
        
        Args:
            image: Image to describe
            focus: Focus area ("general", "academic", "technical", "mathematical")
        
        Returns:
            Detailed description
        """
        focus_prompts = {
            "general": "Describe this image in detail, including all visible elements.",
            "academic": "Analyze this academic content, focusing on educational materials, diagrams, and text.",
            "technical": "Describe the technical aspects, diagrams, code, or engineering content in this image.",
            "mathematical": "Focus on mathematical formulas, equations, graphs, and mathematical concepts in this image."
        }
        
        prompt = focus_prompts.get(focus, focus_prompts["general"])
        
        result = await self.analyze_single_image(image, prompt, structured_output=False)
        return result
    
    async def process_pdf_pages(
        self,
        page_images: List[Union[str, bytes, Image.Image]],
        enable_caching: bool = True
    ) -> List[Dict[str, Any]]:
        """
        Process PDF pages with VLM using the structured format
        
        Args:
            page_images: List of page images
            enable_caching: Whether to use caching
        
        Returns:
            List of structured analysis results for each page
        """
        print(f"📄 Processing {len(page_images)} PDF pages with VLM")
        
        # Use the VLM prompt for structured output
        results = await self.analyze_images_batch(
            page_images,
            prompt=VLM_CONFIG["VLM_PROMPT"],
            structured_output=True
        )
        
        # Format results with page numbers
        formatted_results = []
        for i, result in enumerate(results):
            page_result = {
                "page_number": i + 1,
                "content": result,
                "has_error": isinstance(result, dict) and "error" in result
            }
            formatted_results.append(page_result)
        
        return formatted_results
    
    def create_custom_chain(
        self,
        custom_prompt: str = None,
        enable_structured_output: bool = True
    ):
        """
        Create a VLM processing chain
        
        Args:
            custom_prompt: Optional custom prompt (uses VLM_PROMPT if None)
            enable_structured_output: Whether to enable JSON output parsing
        
        Returns:
            Runnable LangChain chain
        """
        return self.vlm.create_vlm_chain(custom_prompt, enable_structured_output)
    
    async def run_custom_chain(
        self,
        chain,
        input_data: Dict[str, Any]
    ) -> Any:
        """
        Run a custom VLM chain
        
        Args:
            chain: LangChain chain created with create_custom_chain
            input_data: Input data for the chain
        
        Returns:
            Chain output
        """
        try:
            result = await chain.ainvoke(input_data)
            return result
        except Exception as e:
            print(f"❌ Error running custom VLM chain: {e}")
            raise
    
    def get_cache_info(self) -> Dict[str, Any]:
        """Get VLM cache information"""
        return vlm_file_cache.get_cache_info()
    
    def clear_cache(self) -> int:
        """Clear VLM cache"""
        return vlm_file_cache.clear()


# Global service instance - lazy initialization
_vlm_service = None

def get_vlm_service():
    """Get or create VLM service instance"""
    global _vlm_service
    if _vlm_service is None:
        _vlm_service = VLMService()
    return _vlm_service

# For backward compatibility - lazy initialization
# vlm_service will be created on first access
vlm_service = None

def _ensure_vlm_service():
    """Ensure vlm_service is initialized"""
    global vlm_service
    if vlm_service is None:
        vlm_service = get_vlm_service()
    return vlm_service


# Convenience functions for backward compatibility and easy access
async def analyze_image(
    image: Union[str, bytes, Image.Image],
    prompt: str = None,
    structured_output: bool = True
) -> Union[Dict[str, Any], str]:
    """Convenience function to analyze a single image"""
    return await vlm_service.analyze_single_image(image, prompt, structured_output)


async def analyze_images(
    images: List[Union[str, bytes, Image.Image]],
    prompt: str = None,
    batch_size: int = None
) -> List[Union[Dict[str, Any], str]]:
    """Convenience function to analyze multiple images"""
    return await vlm_service.analyze_images_batch(images, prompt, batch_size)


async def extract_text(
    image: Union[str, bytes, Image.Image],
    language: str = "auto"
) -> str:
    """Convenience function to extract text from image"""
    return await vlm_service.extract_text_from_image(image, language)


async def describe_image(
    image: Union[str, bytes, Image.Image],
    focus: str = "general"
) -> str:
    """Convenience function to describe image content"""
    return await vlm_service.describe_image_content(image, focus)
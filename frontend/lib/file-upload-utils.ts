import { ConvexReactClient } from "convex/react";
import { api } from "../convex/_generated/api";

/**
 * Helper function to upload multiple files to Convex
 */
export async function uploadFilesToConvex(
  files: File[],
  convex: ConvexReactClient
): Promise<string[]> {
  const uploadedFileIds: string[] = [];

  for (const file of files) {
    try {
      // Get content type
      const contentType = file.type || getContentTypeByExtension(file.name);

      // Generate upload URL
      const uploadUrl = await convex.mutation(api.files.generateUploadUrl, {
        filename: file.name,
        contentType,
      });

      // Upload file to Convex storage
      const uploadResponse = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": contentType },
        body: file,
      });

      if (!uploadResponse.ok) {
        throw new Error(`Upload failed: ${uploadResponse.statusText}`);
      }

      const result = await uploadResponse.json();
      const storageId = result.storageId;

      // Save file metadata to database
      const fileId = await convex.mutation(api.files.saveStorageId, {
        storageId,
        filename: file.name,
        contentType,
      });

      uploadedFileIds.push(fileId);
      console.log(`✅ Uploaded file: ${file.name} with ID: ${fileId}`);
    } catch (error) {
      console.error(`❌ Error uploading file ${file.name}:`, error);
      throw new Error(`Failed to upload ${file.name}: ${error}`);
    }
  }

  return uploadedFileIds;
}

/**
 * Get content type based on file extension
 */
function getContentTypeByExtension(filename: string): string {
  const ext = filename.toLowerCase().split('.').pop();
  
  switch (ext) {
    case 'pdf':
      return 'application/pdf';
    case 'ppt':
      return 'application/vnd.ms-powerpoint';
    case 'pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case 'doc':
      return 'application/msword';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    default:
      return 'application/octet-stream';
  }
}

/**
 * Get file URLs from Convex file IDs for backend processing
 */
export async function getFileUrlsFromConvex(
  fileIds: string[],
  convex: ConvexReactClient
): Promise<string[]> {
  const urls: string[] = [];

  for (const fileId of fileIds) {
    try {
      const downloadUrl = await convex.query(api.files.getDownloadUrl, {
        id: fileId as any, // Type assertion for ID
      });
      
      if (downloadUrl) {
        urls.push(downloadUrl);
      }
    } catch (error) {
      console.error(`❌ Error getting URL for file ${fileId}:`, error);
      throw new Error(`Failed to get URL for file ${fileId}: ${error}`);
    }
  }

  return urls;
}

/**
 * Combined function: Upload files to Convex and return URLs for backend
 */
export async function uploadFilesAndGetUrls(
  files: File[],
  convex: ConvexReactClient
): Promise<{
  fileIds: string[];
  fileUrls: string[];
}> {
  const fileIds = await uploadFilesToConvex(files, convex);
  const fileUrls = await getFileUrlsFromConvex(fileIds, convex);

  return {
    fileIds,
    fileUrls,
  };
}
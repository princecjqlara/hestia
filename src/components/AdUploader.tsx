'use client';

import { useState } from 'react';

interface AdUploaderProps {
    businessId: string;
    onUploadComplete?: (ad: any) => void;
}

export default function AdUploader({ businessId, onUploadComplete }: AdUploaderProps) {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const [dragOver, setDragOver] = useState(false);

    const handleUpload = async (files: FileList | null) => {
        if (!files || files.length === 0) return;

        setUploading(true);
        setError('');

        try {
            for (const file of Array.from(files)) {
                // Check file type
                if (!file.type.startsWith('image/')) {
                    setError('Only image files are allowed');
                    continue;
                }

                // Check file size (max 10MB)
                if (file.size > 10 * 1024 * 1024) {
                    setError('File size must be less than 10MB');
                    continue;
                }

                const formData = new FormData();
                formData.append('file', file);
                formData.append('business_id', businessId);

                const response = await fetch('/api/ads', {
                    method: 'POST',
                    body: formData,
                });

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.error || 'Upload failed');
                }

                if (onUploadComplete) {
                    onUploadComplete(data.ad);
                }
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Upload failed');
        } finally {
            setUploading(false);
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setDragOver(false);
        handleUpload(e.dataTransfer.files);
    };

    return (
        <div>
            <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer ${dragOver
                        ? 'border-purple-500 bg-purple-500/10'
                        : 'border-gray-600 hover:border-purple-500/50'
                    }`}
            >
                <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={(e) => handleUpload(e.target.files)}
                    className="hidden"
                    id={`upload-${businessId}`}
                    disabled={uploading}
                />
                <label
                    htmlFor={`upload-${businessId}`}
                    className="cursor-pointer"
                >
                    {uploading ? (
                        <div className="flex flex-col items-center gap-3">
                            <svg className="animate-spin h-10 w-10 text-purple-500" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                            </svg>
                            <p className="text-gray-400">Uploading...</p>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-14 h-14 rounded-full bg-purple-500/20 flex items-center justify-center">
                                <span className="text-2xl">📷</span>
                            </div>
                            <div>
                                <p className="text-white font-medium">
                                    Drop images here or click to upload
                                </p>
                                <p className="text-sm text-gray-400 mt-1">
                                    Supports JPG, PNG, WebP (max 10MB)
                                </p>
                            </div>
                        </div>
                    )}
                </label>
            </div>

            {error && (
                <div className="mt-3 bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-2 rounded-lg text-sm">
                    {error}
                </div>
            )}
        </div>
    );
}

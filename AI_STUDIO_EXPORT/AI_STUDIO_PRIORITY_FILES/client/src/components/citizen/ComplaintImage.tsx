import React, { useEffect, useState } from 'react';
import { apiClient } from '@/utils/api';

interface ComplaintImageProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  src: string;
}

export const ComplaintImage: React.FC<ComplaintImageProps> = ({ src, alt, ...props }) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    const requestUrl = src.startsWith('/api/v1/') ? src.slice('/api/v1'.length) : src;
    void apiClient.get<Blob>(requestUrl, { responseType: 'blob' }).then((response) => {
      createdUrl = URL.createObjectURL(response.data);
      if (active) setObjectUrl(createdUrl);
      else URL.revokeObjectURL(createdUrl);
    }).catch(() => { if (active) setObjectUrl(null); });
    return () => { active = false; if (createdUrl) URL.revokeObjectURL(createdUrl); };
  }, [src]);

  return objectUrl ? <img src={objectUrl} alt={alt} {...props} /> : <div className={props.className} aria-label={alt} />;
};

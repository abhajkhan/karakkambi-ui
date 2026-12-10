// Utility: Format ISO timestamp to just time (e.g., "3:45 PM")
export const formatTimeOnly = (isoString: string): string => {
  const date = new Date(isoString);
  return date.toLocaleTimeString('en-US', { 
    hour: 'numeric', 
    minute: '2-digit',
    hour12: true 
  });
};

// Utility: Get date string for comparison (YYYY-MM-DD) in local timezone
export const getDateKey = (isoString: string): string => {
  const date = new Date(isoString);
  // Use local timezone to get YYYY-MM-DD
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

// Utility: Format date for display in floating bubble (e.g., "Today", "Yesterday", or "January 15, 2024")
export const formatDateForDisplay = (isoString: string): string => {
  const date = new Date(isoString);
  const now = new Date();
  
  // Get dates in local timezone for comparison
  const dateStr = date.toLocaleDateString('en-CA'); // YYYY-MM-DD format
  const nowStr = now.toLocaleDateString('en-CA');
  
  // Calculate yesterday's date in local timezone
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toLocaleDateString('en-CA');
  
  if (dateStr === nowStr) {
    return 'Today';
  }
  
  if (dateStr === yesterdayStr) {
    return 'Yesterday';
  }
  
  // For older dates, show the full date in local timezone
  return date.toLocaleDateString('en-IN', { 
    year: 'numeric',
    month: 'long', 
    day: 'numeric'
  });
};

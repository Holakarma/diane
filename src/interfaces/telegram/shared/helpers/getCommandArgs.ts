export const getCommandArgs = (text: string): string[] => text.trim().split(/\s+/).slice(1);

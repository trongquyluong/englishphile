export const gymMockAttemptPrefix = "gym-projection:";

export function isGymMockAttempt(id: string) {
  return id.startsWith(gymMockAttemptPrefix);
}

export const focusTargetId = {
  educationSchool: (educationId: string) => `edu-school:${educationId}`,
  internshipCompany: (internshipId: string) => `internship-company:${internshipId}`,
  personalTitle: (personalId: string) => `personal-title:${personalId}`,
  subProjectTitle: (projectId: string) => `project-title:${projectId}`,
  bullet: (bulletId: string) => `bullet:${bulletId}`,
} as const

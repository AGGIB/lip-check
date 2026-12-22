import { useCallback, useState } from 'react';
import { COURSES, type Course } from '../drills/drills';

const STORAGE_KEY = 'lipcheck.course';

function savedCourse(): Course {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return COURSES.find((c) => c === saved) ?? 'en';
  } catch {
    return 'en'; // storage blocked: start with English
  }
}

/** Which language the learner is checking; remembered between visits. */
export function useCourse(): readonly [Course, (course: Course) => void] {
  const [course, setState] = useState<Course>(savedCourse);
  const setCourse = useCallback((next: Course) => {
    setState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // not persisted; the choice still applies for this session
    }
  }, []);
  return [course, setCourse] as const;
}

import { COURSES, type Course } from '../drills/drills';
import { useI18n } from '../i18n/I18n';
import './course-picker.css';

interface CoursePickerProps {
  readonly value: Course;
  readonly onChange: (course: Course) => void;
}

export function CoursePicker({ value, onChange }: CoursePickerProps) {
  const { t } = useI18n();
  return (
    <fieldset className="courses">
      <legend className="visually-hidden">{t('course.label')}</legend>
      {COURSES.map((course) => (
        <label key={course} className="courses__option">
          <input
            type="radio"
            name="course"
            className="visually-hidden"
            value={course}
            checked={value === course}
            onChange={() => onChange(course)}
          />
          <span>{t(`course.${course}`)}</span>
        </label>
      ))}
    </fieldset>
  );
}

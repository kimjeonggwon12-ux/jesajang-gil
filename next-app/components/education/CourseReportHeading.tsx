import styles from './Education.module.css';

export default function CourseReportHeading({course,title,description,today}:{
  course:string; title:string; description:string;
  today:{label:string;value:string}[];
}) {
  return <>
    <div className={styles.today}>{today.map(({label,value},index) =>
      <div key={index}>{label}<b>{value}</b></div>
    )}</div>
    <h2 className={styles.reportHeading}>{course} {title}<small>{description}</small></h2>
  </>;
}

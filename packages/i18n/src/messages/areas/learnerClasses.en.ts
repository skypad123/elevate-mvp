/**
 * Classes on a teacher's course site, before a seat is booked (ADR 027): the "Upcoming classes" of
 * the home page, the page with all of them (classes/index) and a class's own page (classes/[id]).
 * The class screen of someone with a seat is in `learnerClass`.
 */
export const learnerClassesEn = {
  // The home page's row of classes, and the link to the page with all of them
  'learnerClasses.home.title': 'Upcoming classes',
  'learnerClasses.home.seeAll': 'See all',
  // The same row while searching or filtering
  'learnerClasses.home.found': 'Classes',

  // The page with every class that can be booked
  'learnerClasses.list.title': 'Classes',
  'learnerClasses.list.back': 'Home',
  'learnerClasses.list.intro': 'Live classes on set dates. One seat covers every session.',
  'learnerClasses.list.error': 'Could not load classes',
  'learnerClasses.list.none.title': 'No classes coming up',
  'learnerClasses.list.none.body': 'New classes will show here.',

  // A class's card. {start} is the first session's day and time, like "Fri, 15 Jan, 6:30 pm".
  'learnerClasses.card.startSessions': '{start} · {count} sessions',
  // {name} is the instructor's name; {place} the first part of the venue's address
  'learnerClasses.card.withAt': 'With {name} at {place}',
  'learnerClasses.card.withOnline': 'With {name}, online',
  'learnerClasses.seatsLeft.one': '{count} seat left',
  'learnerClasses.seatsLeft.other': '{count} seats left',
  'learnerClasses.full': 'Full',

  // A class's own page
  'learnerClasses.page.back': 'Classes',
  'learnerClasses.page.notFound.title': 'Class not found',
  'learnerClasses.page.notFound.body': 'This class is not on this site, or is no longer open.',
  'learnerClasses.page.notFound.action': 'See the classes',
  'learnerClasses.page.inPerson': 'Class in person',
  'learnerClasses.page.online': 'Online class',
  'learnerClasses.page.sessions': 'When it meets',
  // A session with no name of its own. {number} is its place in the class, from 1.
  'learnerClasses.session': 'Session {number}',
  'learnerClasses.page.instructor': 'Your instructor',
  // The courses whose lessons the class can use; each opens its own page
  'learnerClasses.page.courses': 'Goes with these courses',
  'learnerClasses.page.course': 'Goes with this course',
  'learnerClasses.page.coursesNote': 'A seat in the class does not include the course itself.',

  // The booking card: what the price covers. {count} is the number of sessions, 3 or more.
  'learnerClasses.book.eyebrow.one': 'One seat, one session',
  'learnerClasses.book.eyebrow.both': 'One seat, both sessions',
  'learnerClasses.book.eyebrow.all': 'One seat, all {count} sessions',
  'learnerClasses.book.action': 'Book a seat',
  // The button in the phone app; it opens this page on the web
  'learnerClasses.book.onWeb': 'Book on the web',
  'learnerClasses.book.nativeNote':
    'Booking opens this page in your browser. Your seat appears here afterwards.',
  // Shown after the learner left Stripe's checkout without paying
  'learnerClasses.book.cancelled':
    'Payment was cancelled and no seat was booked. You can try again while there are seats.',
  'learnerClasses.book.haveSeat': 'You have a seat',
  'learnerClasses.book.viewSeat': 'View your class',
  // Why there is no button
  'learnerClasses.book.full': 'This class is full.',
  'learnerClasses.book.started': 'This class has started, so it can no longer be booked.',
  'learnerClasses.book.classCancelled': 'This class was cancelled.',
  'learnerClasses.book.closed': 'This class is not open for booking.',
  // The sessions in one line, when there are more than three. {start} is the first
  // session's day and time, {end} the day of the last.
  'learnerClasses.book.manySessions': '{count} sessions, {start} to {end}',
  'learnerClasses.book.instructor': 'With {name}',
  'learnerClasses.book.online': 'Online',
  'learnerClasses.book.lessons.one': '{count} lesson to go with it',
  'learnerClasses.book.lessons.other': '{count} lessons to go with it',
  'learnerClasses.book.files.one': '{count} file to download',
  'learnerClasses.book.files.other': '{count} files to download',
  // The certificate, for a class with no lessons and for one with lessons
  'learnerClasses.book.certificate.one': 'Certificate for attending',
  'learnerClasses.book.certificate.both': 'Certificate for attending both sessions',
  'learnerClasses.book.certificate.all': 'Certificate for attending all {count} sessions',
  'learnerClasses.book.certificate.lessons':
    'Certificate for attending every session and finishing the lessons',
} as const

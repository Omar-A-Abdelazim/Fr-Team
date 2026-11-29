/** Built-in example emails that worked for IEEE MET (admins can add more in the Templates page). */
export type EmailTemplate = { id: string; title: string; kind: string; body: string; builtIn?: boolean };

export const BUILT_IN_TEMPLATES: EmailTemplate[] = [
  {
    id: "builtin-water-partner",
    title: "Water partner for GENESIS 0.1 (Nestlé Pure Life)",
    kind: "Catering & Materials",
    builtIn: true,
    body: `Dear Nestlé Pure Life Team,

I'm reaching out on behalf of IEEE MET Student Branch to explore a potential partnership with Nestlé Pure Life for our upcoming event, GENESIS 0.1.

GENESIS 0.1 is a student-focused technology event that brings together university students and fresh graduates through technical tracks, challenges, and an offline competition day. The event is designed to create an engaging environment where young talents can learn, compete, connect, and showcase their skills.

Event details:
Date: 19 September 2026
Location: Creativa Innovation Hub, Mansoura University

As we prepare for the offline competition day, we would love to have Nestlé Pure Life as our Water Partner, providing bottled water for participants and attendees throughout the event.

In return, we would be happy to provide Nestlé Pure Life with brand visibility throughout the event, including social media exposure, branding within the venue, and opportunities for direct engagement with our audience.

We believe this partnership would be a natural fit, allowing Nestlé Pure Life to support a meaningful youth initiative while connecting with an engaged community of students and emerging talents.

We would be glad to share our event profile and partnership proposal and discuss the opportunity further.

Looking forward to the possibility of having Nestlé Pure Life as part of GENESIS 0.1.

Best regards,
Shahd Elhosiny
Treasurer
IEEE MET Student Branch`,
  },
  {
    id: "builtin-kids-event-sponsor",
    title: "Sponsor for a kids' tech event (Makers)",
    kind: "Fund",
    builtIn: true,
    body: `Dear Makers,

Greetings from all of us in IEEE MET Student Branch

This is Mariam Maged, a Financial Resources volunteer at IEEE METSB

We are honoured to invite Makers to join us as a valuable sponsor for our upcoming event, which will be held at Tiba Modern International Schools on 8,9,10 February 2026

IEEE is the world's largest professional association with a core purpose of fostering technological innovation and excellence for the benefit of humanity

Our event is organized by the IEEE MET Student Branch and includes a variety of interactive sessions and activities designed for children, led by expert speakers and instructors. The event aims to empower kids by helping them develop technical skills in a simple, hands-on way, while encouraging them to ask questions and engage in open discussions with professionals.

We believe that your presence and support would have a significant impact on the event's success, and we would be honoured to collaborate with you

For further information, kindly review the event proposal attached

We would be extremely grateful if you could respond before 4/2/2026 to help us commit to our timeline

If you have any inquiries, please do not hesitate to contact us

Looking forward to hearing from you as soon as possible

Best regards,
Mariam Maged
Financial Resources volunteer, IEEE MET Student Branch`,
  },
];

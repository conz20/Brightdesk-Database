// Example records for the ready-made databases, so that forms, queries and reports show something. Names and numbers are made up.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDatabaseExamples = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // A day counted from today, so the examples are never out of date.
  const day = from => ({ from });

  // One line for each record, in the order of the fields. A link holds the first box of the record it points to.
  // Calculated fields and files are left out.
  const ROWS = {
    studio: {
      Members: [
        ['Mara Olsen', 'Etchings', '0491 570 156', 'mara@example.com', day(-900), 'First week', ''],
        ['Theo Price', 'Ceramics', '0491 570 157', 'theo@example.com', day(-620), 'Second week', 'Knows the kiln best.'],
        ['Ines Roth', 'Posters', '0491 570 158', 'ines@example.com', day(-210), 'Third week', '']
      ],
      Equipment: [
        ['Etching press', 'Back room', 'Mara Olsen', 'Sign-up sheet'],
        ['Kiln (cone 10)', 'Yard shed', 'Theo Price', '48 hours before'],
        ['Large-format printer', 'Office', 'Ines Roth', 'Calendar'],
        ['Light table', 'North windows', 'Anyone', 'First come']
      ],
      Bookings: [
        ['Etching press', 'Mara Olsen', day(1), 'Morning', false],
        ['Kiln (cone 10)', 'Theo Price', day(3), 'Evening', false],
        ['Large-format printer', 'Ines Roth', day(-2), 'Afternoon', true]
      ]
    },
    timesheets: {
      People: [
        ['Grace Webb', 'Designer', 85, '0491 570 006', 'grace@example.com'],
        ['Leo Hart', 'Carpenter', 70, '0491 570 156', 'leo@example.com']
      ],
      Jobs: [
        ['Reception desk', 'Bright Dental', 40, 'Open'],
        ['Shelves', 'City Library', 25, 'Waiting']
      ],
      Hours: [
        ['Grace Webb', 'Reception desk', day(-3), 6, 85, 'Drawings and colours'],
        ['Leo Hart', 'Reception desk', day(-2), 7.5, 70, 'Cut the wood'],
        ['Leo Hart', 'Shelves', day(-1), 4, 70, 'Measured the room']
      ]
    },
    pipeline: {
      Companies: [
        ['Bright Dental', 'Ben Okafor', '0491 570 156', 'ben@example.com', 'https://example.com', 'Likes short emails.'],
        ['City Library', 'Daniel Kim', '0491 570 158', 'daniel@example.com', '', ''],
        ['Green Pack', 'Chloe Martin', '0491 570 157', 'chloe@example.com', 'https://example.com', 'Decides in March.']
      ],
      Chances: [
        ['Furniture for the waiting room', 'Bright Dental', 'Offer sent', 6400, 60, 'Call about the offer', day(2)],
        ['Shelves for the reading room', 'City Library', 'Talking', 12800, 40, 'Measure the room', day(5)],
        ['Packing tables', 'Green Pack', 'New', 3900, 20, 'Send three pictures', day(9)],
        ['Reception desk', 'Bright Dental', 'Won', 4200, 100, '', '']
      ],
      Talks: [
        ['Furniture for the waiting room', day(-6), 'Meeting', 'Twelve chairs, easy to clean, in light wood.'],
        ['Furniture for the waiting room', day(-1), 'Email', 'Sent the offer with two colours.'],
        ['Shelves for the reading room', day(-3), 'Phone', 'Needs an answer before the council meets.']
      ]
    },
    helpdesk: {
      People: [
        ['Grace Webb', 'Office', '0491 570 006', 'grace@example.com', '12'],
        ['Sam Reid', 'Shop', '0491 570 156', 'sam@example.com', 'Front desk'],
        ['Omar Said', 'Workshop', '0491 570 157', 'omar@example.com', '3']
      ],
      Problems: [
        ['Printer stops after two pages', 'Grace Webb', day(-2), 'High', 'Being solved', 'Leo Hart', 'It happens with thick paper.'],
        ['Cannot open the price list', 'Sam Reid', day(-1), 'Normal', 'New', 'Ivy Chen', 'The file asks for a password.'],
        ['New screen for the workshop', 'Omar Said', day(-9), 'Low', 'Waiting', 'Leo Hart', 'Ordered, arrives next week.'],
        ['Card reader is slow', 'Sam Reid', day(-14), 'High', 'Solved', 'Ivy Chen', 'Only in the afternoon.']
      ],
      Steps: [
        ['Printer stops after two pages', day(-1), 'Leo Hart', 'Cleaned the rollers. Better, but not gone.', 25],
        ['Printer stops after two pages', day(0), 'Leo Hart', 'Ordered a new roller.', 10],
        ['Card reader is slow', day(-12), 'Ivy Chen', 'Moved it closer to the router.', 40]
      ]
    },
    donations: {
      Givers: [
        ['Amelia Stone', 'Person', '0491 570 006', 'amelia@example.com', '14 Dock Road', 'Newcastle', 'NSW', '2300', 'Helps at the summer fair.'],
        ['Bright Dental', 'Company', '0491 570 156', 'hello@example.com', '8 High Street', 'Ballarat', 'VIC', '3350', ''],
        ['Daniel Kim', 'Person', '0491 570 158', 'daniel@example.com', '1 Library Lane', 'Hobart', 'TAS', '7000', 'Likes letters on paper.']
      ],
      Projects: [
        ['New playground', 12000, day(-60), day(120), 'Swings, a slide and shade.'],
        ['Library on wheels', 8500, day(-20), day(200), 'A van full of books.']
      ],
      Gifts: [
        ['Amelia Stone', 'New playground', day(-30), 150, 'Transfer', true, true],
        ['Bright Dental', 'New playground', day(-12), 2000, 'Transfer', true, false],
        ['Daniel Kim', 'Library on wheels', day(-5), 75, 'Card', false, false],
        ['Amelia Stone', 'Library on wheels', day(-2), 100, 'Card', false, false]
      ]
    },
    vehicles: {
      Vehicles: [
        ['White van', 'ABC 123', 'Van', 'Leo Hart', day(-900), day(12), day(140), 'Has the ladder on the roof.'],
        ['Blue car', 'DEF 456', 'Car', 'Ivy Chen', day(-400), day(75), day(60), ''],
        ['Small trailer', 'GHI 789', 'Trailer', '', day(-1500), day(28), day(28), 'Kept behind the workshop.']
      ],
      Services: [
        ['White van', day(-170), 84200, 'Oil, filters and new wipers', 'Corner Garage', 420],
        ['White van', day(-20), 91650, 'Two new tyres', 'Tyre House', 380],
        ['Blue car', day(-100), 32100, 'First large service', 'Corner Garage', 310]
      ],
      Fuel: [
        ['White van', day(-9), 62, 1.95],
        ['White van', day(-2), 58, 1.89],
        ['Blue car', day(-4), 38, 1.92]
      ]
    },
    contacts: {
      Contacts: [
        [
          'Amelia Stone',
          'Harbour Roasters',
          'Supplier',
          '0491 570 006',
          'amelia@example.com',
          'https://example.com',
          '14 Dock Road',
          'Newcastle',
          'NSW',
          '2300',
          '1984-03-12',
          'Call before noon.'
        ],
        ['Ben Okafor', 'Bright Dental', 'Customer', '0491 570 156', 'ben@example.com', '', '8 High Street', 'Ballarat', 'VIC', '3350', '1979-11-02', ''],
        [
          'Chloe Martin',
          'Green Pack',
          'Supplier',
          '0491 570 157',
          'chloe@example.com',
          'https://example.com',
          '230 Station Street',
          'Geelong',
          'VIC',
          '3220',
          '1991-07-25',
          ''
        ],
        ['Daniel Kim', 'City Library', 'Customer', '0491 570 158', 'daniel@example.com', '', '1 Library Lane', 'Hobart', 'TAS', '7000', '1988-01-30', ''],
        ['Ella Novak', '', 'Friend', '0491 570 159', 'ella@example.com', '', '5 Garden Close', 'Cairns', 'QLD', '4870', '1990-09-08', 'Likes crime novels.']
      ],
      Calls: [
        ['Amelia Stone', day(-3), 'Phone', 'New prices for beans', day(4), false],
        ['Amelia Stone', day(-20), 'Email', 'Sent the yearly order', '', true],
        ['Ben Okafor', day(-1), 'Meeting', 'Wants an offer for forty people', day(2), false],
        ['Chloe Martin', day(-9), 'Phone', 'One box was damaged', day(-5), true],
        ['Daniel Kim', day(-6), 'Letter', 'Thank you for the open day', day(6), false]
      ]
    },
    orders: {
      Customers: [
        ['Bright Dental', '0491 570 156', 'orders@example.com', '8 High Street', 'Ballarat', 'VIC', '3350', 'Delivery on Tuesdays.'],
        ['City Library', '0491 570 158', 'library@example.com', '1 Library Lane', 'Hobart', 'TAS', '7000', ''],
        ['Corner Cafe', '0491 570 110', 'cafe@example.com', '66 Beach Road', 'Cairns', 'QLD', '4870', '']
      ],
      Products: [
        ['Coffee beans, 1 kg', 'CF-100', 24.5, true, ''],
        ['Paper cups, box of 500', 'CU-500', 39, true, ''],
        ['Oat milk, 1 litre', 'OM-001', 3.2, true, ''],
        ['Gift box', 'GB-010', 45, false, 'Back in spring.']
      ],
      Orders: [
        ['1001', 'Bright Dental', day(-12), 'Finished', true, ''],
        ['1002', 'Corner Cafe', day(-5), 'Sent', false, 'Leave it at the back door.'],
        ['1003', 'City Library', day(-2), 'Packed', true, ''],
        ['1004', 'Corner Cafe', day(0), 'New', false, '']
      ],
      'Order lines': [
        ['1001', 'Coffee beans, 1 kg', 4, 24.5],
        ['1001', 'Oat milk, 1 litre', 12, 3.2],
        ['1002', 'Coffee beans, 1 kg', 10, 23],
        ['1002', 'Paper cups, box of 500', 2, 39],
        ['1003', 'Gift box', 3, 45],
        ['1004', 'Oat milk, 1 litre', 24, 3]
      ]
    },
    stock: {
      Suppliers: [
        ['Harbour Roasters', 'Amelia Stone', '0491 570 006', 'amelia@example.com', 'https://example.com', ''],
        ['Green Pack', 'Chloe Martin', '0491 570 157', 'chloe@example.com', 'https://example.com', 'Free delivery from $200.'],
        ['Valley Foods', 'Jack Osborne', '0491 570 110', 'jack@example.com', '', '']
      ],
      Items: [
        ['Coffee beans, 1 kg', 'CF-100', 'Harbour Roasters', 'Shelf A', 18, 10, 15.4, ''],
        ['Chocolate powder', 'CH-250', 'Harbour Roasters', 'Shelf A', 11, 4, 8.2, ''],
        ['Paper cups, box of 500', 'CU-500', 'Green Pack', 'Shelf B', 3, 5, 27, 'Order more this week.'],
        ['Napkins, pack of 200', 'NA-200', 'Green Pack', 'Shelf B', 0, 8, 3.6, ''],
        ['Oat milk, 1 litre', 'OM-001', 'Valley Foods', 'Cool room', 42, 20, 1.9, '']
      ],
      'Stock changes': [
        ['Coffee beans, 1 kg', day(-7), 'Came in', 20, ''],
        ['Coffee beans, 1 kg', day(-2), 'Went out', -2, ''],
        ['Paper cups, box of 500', day(-4), 'Went out', -2, ''],
        ['Napkins, pack of 200', day(-1), 'Counted', 0, 'Nothing left on the shelf.'],
        ['Oat milk, 1 litre', day(-3), 'Broken', -1, '']
      ]
    },
    assets: {
      People: [
        ['Grace Webb', 'Office', '0491 570 006', 'grace@example.com'],
        ['Leo Hart', 'Workshop', '0491 570 156', 'leo@example.com'],
        ['Ivy Chen', 'Office', '0491 570 157', 'ivy@example.com']
      ],
      Equipment: [
        ['Laptop 14 inch', 'LT-2041', 'Computer', 'Good', 'Grace Webb', day(-400), 1650, day(330), ''],
        ['Cordless drill', 'DR-1180', 'Tool', 'Worn', 'Leo Hart', day(-900), 240, day(-170), 'The battery does not last.'],
        ['Delivery van', 'VN-7712', 'Vehicle', 'Good', 'Leo Hart', day(-1500), 28500, '', ''],
        ['Work phone', 'PH-3307', 'Phone', 'New', 'Ivy Chen', day(-60), 720, day(670), ''],
        ['Office chair', 'FC-0031', 'Furniture', 'Broken', '', day(-2100), 310, '', 'To be repaired or replaced.']
      ],
      Service: [
        ['Delivery van', day(-120), 'City Garage', 480, 'Oil, brakes and tyres', day(18)],
        ['Cordless drill', day(-40), 'Leo Hart', 35, 'New chuck', day(140)],
        ['Laptop 14 inch', day(-30), 'Ivy Chen', 0, 'Cleaned and updated', day(60)]
      ]
    },
    projects: {
      Projects: [
        ['New website', 'Going', day(-20), day(40), 12000, 'The shop stays open while we build.'],
        ['Open day', 'Planned', day(10), day(45), 3500, ''],
        ['New shelves', 'Finished', day(-60), day(-25), 1800, '']
      ],
      Tasks: [
        ['Talk to ten customers', 'New website', 'Ivy Chen', 'High', day(2), false, ''],
        ['Two designs', 'New website', 'Sam Reid', 'High', day(6), false, ''],
        ['Write the texts', 'New website', 'Leo Hart', 'Normal', day(16), false, ''],
        ['Book the hall', 'Open day', 'Grace Webb', 'High', day(5), false, 'Ask for the piano too.'],
        ['Build the shelves', 'New shelves', 'Leo Hart', 'Normal', day(-27), true, '']
      ],
      Hours: [
        ['Talk to ten customers', day(-3), 'Ivy Chen', 4, ''],
        ['Two designs', day(-2), 'Sam Reid', 6.5, ''],
        ['Two designs', day(-1), 'Sam Reid', 5, 'First design is ready.'],
        ['Build the shelves', day(-28), 'Leo Hart', 8, '']
      ]
    },
    members: {
      Members: [
        ['Hannah Price', day(-700), 'Adult', '0491 570 006', 'hannah@example.com', '3 Mill Street', 'Bendigo', 'VIC', '3550', true, ''],
        ['Omar Haddad', day(-320), 'Family', '0491 570 156', 'omar@example.com', '19 Park Road', 'Bendigo', 'VIC', '3550', true, 'Two children.'],
        ['Lucy Tran', day(-95), 'Adult', '0491 570 157', 'lucy@example.com', '7 River Lane', 'Echuca', 'VIC', '3564', true, ''],
        [
          'Peter Wallace',
          day(-4200),
          'Life member',
          '0491 570 158',
          'peter@example.com',
          '42 Church Street',
          'Bendigo',
          'VIC',
          '3550',
          true,
          'Helped to start the club.'
        ],
        ['Mia Rossi', day(-900), 'Adult', '0491 570 159', 'mia@example.com', '11 Hill Street', 'Kyneton', 'VIC', '3444', false, '']
      ],
      Payments: [
        ['Hannah Price', day(-40), 120, 'Membership', 'Card'],
        ['Omar Haddad', day(-38), 210, 'Membership', 'Bank transfer'],
        ['Lucy Tran', day(-12), 25, 'Event', 'Cash'],
        ['Peter Wallace', day(-8), 100, 'Donation', 'Cash']
      ],
      Visits: [
        ['Hannah Price', day(-7), 'Tennis'],
        ['Omar Haddad', day(-7), 'Swimming'],
        ['Lucy Tran', day(-2), 'Tennis']
      ]
    },
    event: {
      Guests: [
        ['Amelia Stone', '0491 570 006', 'amelia@example.com', 'Coming', 2, '1', 'Vegetarian', '14 Dock Road', 'Newcastle', 'NSW', '2300', ''],
        ['Ben Okafor', '0491 570 156', 'ben@example.com', 'Coming', 4, '2', '', '8 High Street', 'Ballarat', 'VIC', '3350', 'Two children.'],
        ['Daniel Kim', '0491 570 158', 'daniel@example.com', 'Not yet', 1, '', '', '1 Library Lane', 'Hobart', 'TAS', '7000', ''],
        ['Ella Novak', '0491 570 159', 'ella@example.com', 'Coming', 1, '1', 'No nuts', '5 Garden Close', 'Cairns', 'QLD', '4870', ''],
        ['Jack Osborne', '0491 570 110', 'jack@example.com', 'Not coming', 0, '', '', '9 Forest Way', 'Orange', 'NSW', '2800', 'Sends his best wishes.']
      ],
      Costs: [
        ['Hall', 'City Library', 900, 450, day(20)],
        ['Food and drink', 'Valley Foods', 1650, 0, day(30)],
        ['Music', 'The Blue Notes', 600, 200, day(34)],
        ['Flowers', 'Rose and Fern', 240, 240, day(-3)]
      ],
      'To do': [
        ['Call the guests who have not answered', 'Grace Webb', day(5), false],
        ['Make a seating plan', 'Ivy Chen', day(18), false],
        ['Send the invitations', 'Grace Webb', day(-10), true]
      ]
    },
    library: {
      Borrowers: [
        ['Hannah Price', '0491 570 006', 'hannah@example.com', ''],
        ['Omar Haddad', '0491 570 156', 'omar@example.com', ''],
        ['Lucy Tran', '0491 570 157', 'lucy@example.com', 'Reads two books a week.']
      ],
      Titles: [
        ['The Garden Year', 'R. Fielding', 'Gardening', 2019, '', 'A1', ''],
        ['Bread at Home', 'M. Laurent', 'Cooking', 2021, '', 'A2', ''],
        ['A Short History of Maps', 'T. Ashworth', 'History', 2008, '', 'B4', ''],
        ['Night Train North', 'E. Lund', 'Crime', 2023, '', 'C1', 'Very popular.'],
        ['Birds of the Coast', 'S. Moreau', 'Nature', 2015, '', 'A3', '']
      ],
      Loans: [
        ['Night Train North', 'Lucy Tran', day(-9), day(12), false],
        ['Bread at Home', 'Omar Haddad', day(-16), day(5), false],
        ['The Garden Year', 'Hannah Price', day(-40), day(-19), true]
      ]
    },
    students: {
      Students: [
        ['Ava Bennett', '2014-05-18', 'Claire Bennett', '0491 570 006', 'claire@example.com', ''],
        ['Noah Silva', '2013-12-03', 'Rui Silva', '0491 570 156', 'rui@example.com', ''],
        ['Zoe Walker', '2014-08-27', 'Tom Walker', '0491 570 157', 'tom@example.com', ''],
        ['Finn Larsen', '2014-02-11', 'Inga Larsen', '0491 570 158', 'inga@example.com', '']
      ],
      Classes: [
        ['Piano for beginners', 'Mei Tan', 'Room 2', 'Tuesday', '15:30'],
        ['Drawing', 'Sam Reid', 'Studio', 'Thursday', '16:00'],
        ['Chess', 'Leo Hart', 'Room 1', 'Friday', '15:45']
      ],
      Places: [
        ['Ava Bennett', 'Piano for beginners', day(-60), false],
        ['Noah Silva', 'Chess', day(-60), false],
        ['Zoe Walker', 'Drawing', day(-45), false],
        ['Finn Larsen', 'Chess', day(-30), false],
        ['Ava Bennett', 'Drawing', day(-30), false]
      ],
      Marks: [
        ['Ava Bennett', 'Piano for beginners', day(-10), 'First piece', 86],
        ['Noah Silva', 'Chess', day(-8), 'Small tournament', 74],
        ['Zoe Walker', 'Drawing', day(-6), 'Still life', 91],
        ['Finn Larsen', 'Chess', day(-8), 'Small tournament', 68]
      ]
    },
    home: {
      Rooms: [
        ['Living room', ''],
        ['Kitchen', ''],
        ['Study', '']
      ],
      Things: [
        ['Sofa', 'Living room', 'Furniture', 'Hartley', '', day(-1100), 1900, 900, ''],
        ['Television', 'Living room', 'Electronics', 'Northlight', 'TV-88213', day(-500), 1150, 600, ''],
        ['Coffee machine', 'Kitchen', 'Kitchen', 'Casa Crema', 'CM-4410', day(-300), 640, 450, ''],
        ['Laptop', 'Study', 'Electronics', 'Fieldbook', 'FB-20931', day(-200), 1650, 1200, ''],
        ['Painting of the harbour', 'Study', 'Art', 'N. Lindqvist', '', day(-3000), 800, 1400, 'A present from Ella.']
      ]
    },
    recipes: {
      Recipes: [
        ['Tomato soup', 'Lunch', 4, 35, 'Fry the onion. Add the tomatoes and the stock. Cook for 25 minutes and blend.', '', true],
        ['Banana pancakes', 'Breakfast', 2, 15, 'Mash the bananas, stir in the eggs and the oats, and fry small pancakes.', '', true],
        ['Lentil curry', 'Dinner', 4, 45, 'Fry the spices, add the lentils and the coconut milk, and cook until soft.', '', false],
        ['Lemon cake', 'Dessert', 8, 60, 'Mix everything, bake for 45 minutes and pour over the lemon juice.', '', false]
      ],
      Ingredients: [
        ['Tomato soup', 'Tomatoes', '1 kg'],
        ['Tomato soup', 'Onion', '1'],
        ['Tomato soup', 'Vegetable stock', '500 ml'],
        ['Banana pancakes', 'Bananas', '2'],
        ['Banana pancakes', 'Eggs', '2'],
        ['Banana pancakes', 'Oats', '60 g'],
        ['Lentil curry', 'Red lentils', '250 g'],
        ['Lentil curry', 'Coconut milk', '400 ml'],
        ['Lemon cake', 'Lemons', '2'],
        ['Lemon cake', 'Flour', '200 g']
      ]
    },
    jobs: {
      Employers: [
        ['Bright Dental', 'https://example.com', 'Ben Okafor', '0491 570 156', 'ben@example.com', ''],
        ['City Library', 'https://example.com', 'Daniel Kim', '0491 570 158', 'daniel@example.com', 'Ten minutes by bike.'],
        ['Harbour Roasters', 'https://example.com', 'Amelia Stone', '0491 570 006', 'amelia@example.com', '']
      ],
      Applications: [
        ['Office manager', 'Bright Dental', '', day(-14), 'Interview', 'Prepare three questions', day(3), ''],
        ['Events assistant', 'City Library', '', day(-6), 'Applied', 'Call if there is no answer', day(8), ''],
        ['Sales assistant', 'Harbour Roasters', '', '', 'To apply', 'Finish the letter', day(1), ''],
        ['Receptionist', 'Bright Dental', '', day(-50), 'Closed', '', '', 'Someone else was chosen.']
      ],
      Interviews: [
        ['Office manager', day(3), '10:30', 'Ben Okafor', '8 High Street, Ballarat', 'Take the certificates.'],
        ['Receptionist', day(-38), '14:00', 'Ben Okafor', 'By phone', '']
      ]
    }
  };

  const dateOf = (from, now) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + from);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  // Puts the examples into a database that was just made from a template. `idOf` gives the id of a table or of one of its fields.
  function addTo(database, template, { service, idOf, now = new Date() }) {
    const made = new Map();
    let db = database;
    for (const [table, columns] of template.tables) {
      const fields = columns.filter(([, type]) => type !== 'calculated' && type !== 'attachment');
      const records = ROWS[template.id][table].map(row => {
        if (row.length !== fields.length) throw new Error(`${template.id}, ${table}: ${row[0]} has ${row.length} values for ${fields.length} fields.`);
        return Object.fromEntries(
          fields.flatMap(([name, type, more], at) => {
            const value = row[at];
            if (value === '') return [];
            if (type !== 'lookup') return [[idOf(table, name), typeof value === 'object' ? dateOf(value.from, now) : value]];
            const id = made.get(`${more.table}.${value}`);
            if (!id) throw new Error(`${template.id}, ${table}: there is no ${value} in ${more.table}.`);
            return [[idOf(table, name), id]];
          })
        );
      });
      db = service.addRecords(db, idOf(table), records);
      const { rows } = db.tables.find(({ id }) => id === idOf(table));
      ROWS[template.id][table].forEach(([first], at) => made.set(`${table}.${first}`, rows[at].id));
    }
    return db;
  }

  return Object.freeze({ ROWS, addTo });
});

// Ready-made databases: tables, links, forms, queries and reports that are ready to fill in. They hold example records when those are asked for.
((root, factory) => {
  const examples = typeof module === 'object' && module.exports ? require('./database-examples') : root.BrightdeskDatabaseExamples;
  const api = factory(examples);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDatabaseTemplates = api;
})(typeof window === 'undefined' ? globalThis : window, examples => {
  'use strict';

  // A field is [name, kind, more]. The kind "list" has choices, "link" names its table, and "sum" is a calculation.
  const list = (name, ...options) => [name, 'select', { options }];
  const link = (name, table, onDelete = 'stop') => [name, 'lookup', { table, onDelete }];
  const sum = (name, formula, result) => [name, 'calculated', { formula, result }];
  const PHONE = ['Phone', 'text'];
  const EMAIL = ['Email', 'email'];
  const NOTES = ['Notes', 'memo'];
  const ADDRESS = [
    ['Street', 'text'],
    ['Town', 'text'],
    ['State', 'text'],
    ['Postcode', 'text']
  ];
  const least = value => ({
    rule: { is: 'least', value: String(value), text: '' }
  });

  // Queries are [name, table, fields, rules, more]; reports are [name, table, group, totals, labels].
  const TEMPLATES = [
    {
      id: 'contacts',
      name: 'Contacts',
      about: 'People and companies, with a list of every call and meeting',
      group: 'People',
      more: 'Keep people and companies together with every call, letter and meeting you had with them.',
      inside: ['Contacts and calls, linked together', 'Who to call back this week', 'A contact list and address labels'],
      words: 'crm customers',
      tables: [
        [
          'Contacts',
          [
            ['Name', 'text', { required: true }],
            ['Company', 'text'],
            list('Kind', 'Customer', 'Supplier', 'Friend', 'Family', 'Other'),
            PHONE,
            EMAIL,
            ['Website', 'url'],
            ...ADDRESS,
            ['Birthday', 'date'],
            NOTES
          ]
        ],
        [
          'Calls',
          [
            link('Contact', 'Contacts', 'delete'),
            ['Date', 'date'],
            list('How', 'Phone', 'Email', 'Meeting', 'Letter'),
            ['About', 'memo'],
            ['Follow up', 'date'],
            ['Done', 'checkbox']
          ]
        ]
      ],
      queries: [
        [
          'Follow up this week',
          'Calls',
          ['Contact', 'About', 'Follow up'],
          [
            ['Follow up', 'nextDays', '7'],
            ['Done', 'no']
          ]
        ],
        ['Find a contact', 'Contacts', ['Name', 'Company', 'Phone', 'Email'], [['Name', 'contains', '[Part of the name?]']]]
      ],
      reports: [
        ['Contact list', 'Contacts', 'Kind', {}],
        ['Address labels', 'Contacts', '', null, '[Name]\n[Street]\n[Town] [State] [Postcode]']
      ]
    },
    {
      id: 'orders',
      name: 'Customers and orders',
      about: 'Customers, products, orders and the lines of every order',
      group: 'Business',
      more: 'Customers, products and orders in one place. Every order adds up by itself.',
      inside: ['Four linked tables with a form for each', 'Orders not paid and sales by product', 'Reports and customer labels'],
      words: 'sales shop invoice',
      tables: [
        ['Customers', [['Name', 'text', { required: true }], PHONE, EMAIL, ...ADDRESS, NOTES]],
        ['Products', [['Product', 'text', { required: true }], ['Code', 'text'], ['Price', 'currency', least(0)], ['Available', 'checkbox'], NOTES]],
        [
          'Orders',
          [
            ['Order number', 'text', { required: true }],
            link('Customer', 'Customers'),
            ['Order date', 'date'],
            list('Status', 'New', 'Packed', 'Sent', 'Finished', 'Cancelled'),
            ['Paid', 'checkbox'],
            NOTES
          ]
        ],
        [
          'Order lines',
          [
            link('Order', 'Orders', 'delete'),
            link('Product', 'Products'),
            ['Quantity', 'number', least(0)],
            ['Price each', 'currency', least(0)],
            sum('Line total', '[Quantity]*[Price each]', 'currency')
          ]
        ]
      ],
      colours: [
        ['Orders', 'Status', 'is', 'New', 'blue'],
        ['Orders', 'Status', 'is', 'Finished', 'green'],
        ['Orders', 'Status', 'is', 'Cancelled', 'grey']
      ],
      queries: [
        [
          'Orders not paid',
          'Orders',
          ['Order number', 'Customer', 'Order date', 'Status'],
          [
            ['Paid', 'no'],
            ['Status', 'isNot', 'Cancelled']
          ]
        ],
        ['Sales by product', 'Order lines', ['Product', 'Quantity:sum', 'Line total:sum'], [], { totals: true }],
        ['Orders of a customer', 'Orders', ['Order number', 'Customer', 'Order date', 'Status'], [['Customer', 'contains', '[Which customer?]']]]
      ],
      reports: [
        ['Orders by status', 'Orders', 'Status', {}],
        ['Order lines', 'Order lines', 'Order', { 'Line total': 'sum' }],
        ['Customer labels', 'Customers', '', null, '[Name]\n[Street]\n[Town] [State] [Postcode]']
      ]
    },
    {
      id: 'stock',
      name: 'Stock',
      about: 'What is on the shelf, who supplies it, and what comes in and goes out',
      group: 'Business',
      more: 'Know what is on the shelf, who supplies it, and what comes in and goes out.',
      inside: ['Items, suppliers and stock changes', 'What has run out and the value by supplier', 'A stock list and shelf labels'],
      words: 'inventory warehouse',
      tables: [
        ['Suppliers', [['Supplier', 'text', { required: true }], ['Contact', 'text'], PHONE, EMAIL, ['Website', 'url'], NOTES]],
        [
          'Items',
          [
            ['Item', 'text', { required: true }],
            ['Code', 'text'],
            link('Supplier', 'Suppliers'),
            ['Place', 'text'],
            ['In stock', 'number', least(0)],
            ['Reorder at', 'number', least(0)],
            ['Cost each', 'currency', least(0)],
            sum('Value', '[In stock]*[Cost each]', 'currency'),
            NOTES
          ]
        ],
        [
          'Stock changes',
          [link('Item', 'Items', 'delete'), ['Date', 'date'], list('Kind', 'Came in', 'Went out', 'Counted', 'Broken'), ['Amount', 'number'], NOTES]
        ]
      ],
      colours: [['Items', 'In stock', 'is', '0', 'red']],
      queries: [
        ['Nothing left', 'Items', ['Item', 'Code', 'Supplier', 'Place'], [['In stock', 'most', '0']]],
        ['Value by supplier', 'Items', ['Supplier', 'In stock:sum', 'Value:sum'], [], { totals: true }]
      ],
      reports: [
        ['Stock list', 'Items', 'Supplier', { Value: 'sum' }],
        ['Shelf labels', 'Items', '', null, '[Item]\n[Code]\n[Place]']
      ]
    },
    {
      id: 'assets',
      name: 'Equipment',
      about: 'Equipment, who has it, and when it was serviced',
      group: 'Business',
      more: 'Know what equipment you have, who has it and when it was last serviced.',
      inside: ['People, equipment and service', 'Service due next month', 'Lists with costs'],
      words: 'equipment maintenance',
      tables: [
        ['People', [['Name', 'text', { required: true }], ['Team', 'text'], PHONE, EMAIL]],
        [
          'Equipment',
          [
            ['Name', 'text', { required: true }],
            ['Serial number', 'text'],
            list('Kind', 'Computer', 'Phone', 'Vehicle', 'Tool', 'Furniture', 'Other'),
            list('Condition', 'New', 'Good', 'Worn', 'Broken'),
            link('Used by', 'People', 'clear'),
            ['Bought', 'date'],
            ['Cost', 'currency', least(0)],
            ['Warranty until', 'date'],
            ['Papers', 'attachment'],
            NOTES
          ]
        ],
        [
          'Service',
          [
            link('Equipment', 'Equipment', 'delete'),
            ['Date', 'date'],
            ['Done by', 'text'],
            ['Cost', 'currency', least(0)],
            ['What was done', 'memo'],
            ['Next service', 'date']
          ]
        ]
      ],
      colours: [
        ['Equipment', 'Condition', 'is', 'Broken', 'red'],
        ['Equipment', 'Condition', 'is', 'Worn', 'amber']
      ],
      queries: [
        ['Service next month', 'Service', ['Equipment', 'Next service', 'Done by'], [['Next service', 'nextDays', '31']]],
        ['Cost by kind', 'Equipment', ['Kind', 'Name:count', 'Cost:sum'], [], { totals: true }]
      ],
      reports: [
        ['Equipment list', 'Equipment', 'Kind', { Cost: 'sum' }],
        ['Service costs', 'Service', 'Equipment', { Cost: 'sum' }]
      ]
    },
    {
      id: 'projects',
      name: 'Projects and tasks',
      about: 'Projects, the tasks in them, and the hours they took',
      group: 'Work',
      more: 'Follow projects, the tasks in them and the hours they took.',
      inside: ['Projects, tasks and hours', 'What is due this week', 'Hours by person and by task'],
      words: 'tasks time',
      tables: [
        [
          'Projects',
          [
            ['Project', 'text', { required: true }],
            list('Status', 'Planned', 'Going', 'Waiting', 'Finished'),
            ['Start', 'date'],
            ['End', 'date'],
            ['Budget', 'currency', least(0)],
            NOTES
          ]
        ],
        [
          'Tasks',
          [
            ['Task', 'text', { required: true }],
            link('Project', 'Projects', 'delete'),
            ['Person', 'text'],
            list('Priority', 'High', 'Normal', 'Low'),
            ['Due', 'date'],
            ['Done', 'checkbox'],
            NOTES
          ]
        ],
        ['Hours', [link('Task', 'Tasks', 'delete'), ['Date', 'date'], ['Person', 'text'], ['Hours', 'number', least(0)], NOTES]]
      ],
      rules: [['Projects', '[Start]<=[End]', 'The end has to come after the start.']],
      colours: [
        ['Tasks', 'Done', 'yes', '', 'green', true],
        ['Tasks', 'Priority', 'is', 'High', 'red']
      ],
      queries: [
        [
          'Due this week',
          'Tasks',
          ['Task', 'Project', 'Person', 'Due'],
          [
            ['Due', 'nextDays', '7'],
            ['Done', 'no']
          ]
        ],
        ['Hours by person', 'Hours', ['Person', 'Hours:sum'], [], { totals: true }]
      ],
      reports: [
        ['Tasks by project', 'Tasks', 'Project', {}],
        ['Hours by task', 'Hours', 'Task', { Hours: 'sum' }]
      ]
    },
    {
      id: 'members',
      name: 'Members and payments',
      about: 'A club: its members, what they pay, and who came',
      group: 'People',
      more: 'For a club or a team: the members, what they pay and who came.',
      inside: ['Members, payments and visits', 'Who paid this year', 'Payment report and address labels'],
      words: 'club association membership',
      tables: [
        [
          'Members',
          [
            ['Name', 'text', { required: true }],
            ['Joined', 'date'],
            list('Kind', 'Adult', 'Child', 'Family', 'Life member'),
            PHONE,
            EMAIL,
            ...ADDRESS,
            ['Active', 'checkbox'],
            NOTES
          ]
        ],
        [
          'Payments',
          [
            link('Member', 'Members'),
            ['Date', 'date'],
            ['Amount', 'currency'],
            list('For', 'Membership', 'Event', 'Donation', 'Other'),
            list('How', 'Cash', 'Card', 'Bank transfer')
          ]
        ],
        ['Visits', [link('Member', 'Members', 'delete'), ['Date', 'date'], ['Activity', 'text']]]
      ],
      queries: [
        ['Paid this year', 'Payments', ['Member', 'Amount:sum'], [['Date', 'thisYear']], { totals: true }],
        ['Active members', 'Members', ['Name', 'Kind', 'Phone', 'Email'], [['Active', 'yes']]]
      ],
      reports: [
        ['Payments', 'Payments', 'For', { Amount: 'sum' }],
        ['Member labels', 'Members', '', null, '[Name]\n[Street]\n[Town] [State] [Postcode]']
      ]
    },
    {
      id: 'event',
      name: 'Event and guests',
      about: 'Guests, their answers, tables, food and what is left to do',
      group: 'Events',
      more: 'Guests and their answers, tables, food, costs and what is left to do.',
      inside: ['Guests, costs and things to do', 'Who has not answered yet', 'Guests by table and invitation labels'],
      words: 'wedding party guests',
      tables: [
        [
          'Guests',
          [
            ['Name', 'text', { required: true }],
            PHONE,
            EMAIL,
            list('Answer', 'Not yet', 'Coming', 'Not coming'),
            ['People', 'number', least(0)],
            ['Table', 'text'],
            ['Food', 'text'],
            ...ADDRESS,
            NOTES
          ]
        ],
        [
          'Costs',
          [
            ['What', 'text', { required: true }],
            ['Supplier', 'text'],
            ['Planned', 'currency', least(0)],
            ['Paid', 'currency', least(0)],
            sum('Left to pay', '[Planned]-[Paid]', 'currency'),
            ['Pay by', 'date']
          ]
        ],
        [
          'To do',
          [
            ['Task', 'text', { required: true }],
            ['Person', 'text'],
            ['Due', 'date'],
            ['Done', 'checkbox']
          ]
        ]
      ],
      colours: [
        ['Guests', 'Answer', 'is', 'Coming', 'green'],
        ['Guests', 'Answer', 'is', 'Not coming', 'grey']
      ],
      queries: [
        ['No answer yet', 'Guests', ['Name', 'Phone', 'Email'], [['Answer', 'is', 'Not yet']]],
        ['How many people', 'Guests', ['Answer', 'People:sum'], [], { totals: true }]
      ],
      reports: [
        ['Guests by table', 'Guests', 'Table', { People: 'sum' }],
        ['Costs', 'Costs', '', { Planned: 'sum', Paid: 'sum', 'Left to pay': 'sum' }],
        ['Invitation labels', 'Guests', '', null, '[Name]\n[Street]\n[Town] [State] [Postcode]']
      ]
    },
    {
      id: 'library',
      name: 'Lending library',
      about: 'Books or other things, who borrowed them, and when they come back',
      group: 'People',
      more: 'Lend books or other things, and know who has them and when they come back.',
      inside: ['Titles, borrowers and loans', 'What is out now', 'Titles by subject'],
      words: 'books loans',
      tables: [
        ['Borrowers', [['Name', 'text', { required: true }], PHONE, EMAIL, NOTES]],
        [
          'Titles',
          [['Title', 'text', { required: true }], ['Writer', 'text'], ['Subject', 'text'], ['Year', 'number'], ['ISBN', 'text'], ['Shelf', 'text'], NOTES]
        ],
        ['Loans', [link('Title', 'Titles', 'delete'), link('Borrower', 'Borrowers'), ['Lent', 'date'], ['Due', 'date'], ['Back', 'checkbox']]]
      ],
      colours: [['Loans', 'Back', 'yes', '', 'green', true]],
      queries: [
        ['Out now', 'Loans', ['Title', 'Borrower', 'Lent', 'Due'], [['Back', 'no']]],
        ['Find a title', 'Titles', ['Title', 'Writer', 'Subject', 'Shelf'], [['Title', 'contains', '[Part of the title?]']]]
      ],
      reports: [
        ['Titles by subject', 'Titles', 'Subject', {}],
        ['Loans', 'Loans', 'Borrower', {}]
      ]
    },
    {
      id: 'students',
      name: 'Students and classes',
      about: 'Students, classes, who is in which class, and marks',
      group: 'School',
      more: 'Students, classes, who is in which class, and their marks.',
      inside: ['Four linked tables with a form for each', 'Average marks', 'Class lists and mark reports'],
      words: 'school teacher grades',
      tables: [
        ['Students', [['Name', 'text', { required: true }], ['Born', 'date'], ['Parent or carer', 'text'], PHONE, EMAIL, NOTES]],
        [
          'Classes',
          [
            ['Class', 'text', { required: true }],
            ['Teacher', 'text'],
            ['Room', 'text'],
            list('Day', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'),
            ['Time', 'text', { mask: '00:00' }]
          ]
        ],
        ['Places', [link('Student', 'Students', 'delete'), link('Class', 'Classes'), ['Started', 'date'], ['Finished', 'checkbox']]],
        [
          'Marks',
          [
            link('Student', 'Students', 'delete'),
            link('Class', 'Classes'),
            ['Date', 'date'],
            ['Work', 'text'],
            [
              'Mark',
              'number',
              {
                rule: {
                  is: 'between',
                  value: '0',
                  to: '100',
                  text: 'A mark is between 0 and 100.'
                }
              }
            ]
          ]
        ]
      ],
      queries: [
        ['Average marks', 'Marks', ['Student', 'Class', 'Mark:average'], [], { totals: true }],
        ['Students in a class', 'Places', ['Class', 'Student', 'Started'], [['Class', 'contains', '[Which class?]']]]
      ],
      reports: [
        ['Class lists', 'Places', 'Class', {}],
        ['Marks', 'Marks', 'Student', { Mark: 'average' }]
      ]
    },
    {
      id: 'home',
      name: 'Home inventory',
      about: 'What you own, room by room, for insurance or a move',
      group: 'Home',
      more: 'Write down what you own, room by room, for insurance or for a move.',
      inside: ['Rooms and the things in them', 'What it cost and what it is worth now', 'Space for photos and receipts'],
      words: 'insurance belongings',
      tables: [
        ['Rooms', [['Room', 'text', { required: true }], NOTES]],
        [
          'Things',
          [
            ['Thing', 'text', { required: true }],
            link('Room', 'Rooms', 'clear'),
            list('Kind', 'Furniture', 'Electronics', 'Kitchen', 'Clothes', 'Jewellery', 'Art', 'Tools', 'Other'),
            ['Maker', 'text'],
            ['Serial number', 'text'],
            ['Bought', 'date'],
            ['Cost', 'currency', least(0)],
            ['Worth now', 'currency', least(0)],
            ['Photos and receipts', 'attachment'],
            NOTES
          ]
        ]
      ],
      queries: [['Worth by room', 'Things', ['Room', 'Thing:count', 'Worth now:sum'], [], { totals: true }]],
      reports: [['Inventory', 'Things', 'Room', { Cost: 'sum', 'Worth now': 'sum' }]]
    },
    {
      id: 'recipes',
      name: 'Recipes',
      about: 'Recipes and their ingredients',
      group: 'Home',
      more: 'Keep your recipes with their ingredients, and find out what you can cook.',
      inside: ['Recipes and ingredients', 'Favourites', 'What can I make with this?'],
      words: 'cooking food',
      tables: [
        [
          'Recipes',
          [
            ['Recipe', 'text', { required: true }],
            list('Meal', 'Breakfast', 'Lunch', 'Dinner', 'Dessert', 'Snack', 'Drink'),
            ['Serves', 'number', least(0)],
            ['Minutes', 'number', least(0)],
            ['Steps', 'memo'],
            ['From', 'url'],
            ['Favourite', 'checkbox']
          ]
        ],
        ['Ingredients', [link('Recipe', 'Recipes', 'delete'), ['Ingredient', 'text', { required: true }], ['Amount', 'text']]]
      ],
      queries: [
        ['Favourites', 'Recipes', ['Recipe', 'Meal', 'Minutes'], [['Favourite', 'yes']]],
        ['What can I make with', 'Ingredients', ['Ingredient', 'Recipe', 'Amount'], [['Ingredient', 'contains', '[Which ingredient?]']]]
      ],
      reports: [['Recipes by meal', 'Recipes', 'Meal', {}]]
    },
    {
      id: 'jobs',
      name: 'Job search',
      about: 'Jobs you applied for, interviews, and what comes next',
      group: 'Work',
      more: 'Follow the jobs you applied for, the interviews and what comes next.',
      inside: ['Employers, applications and interviews', 'Your next steps, by date', 'Applications by stage'],
      words: 'career applications',
      tables: [
        ['Employers', [['Employer', 'text', { required: true }], ['Website', 'url'], ['Contact', 'text'], PHONE, EMAIL, NOTES]],
        [
          'Applications',
          [
            ['Job', 'text', { required: true }],
            link('Employer', 'Employers'),
            ['Advertisement', 'url'],
            ['Applied', 'date'],
            list('Stage', 'To apply', 'Applied', 'Interview', 'Offer', 'Closed'),
            ['Next step', 'text'],
            ['Next date', 'date'],
            ['Papers', 'attachment'],
            NOTES
          ]
        ],
        [
          'Interviews',
          [link('Application', 'Applications', 'delete'), ['Date', 'date'], ['Time', 'text', { mask: '00:00' }], ['With', 'text'], ['Place', 'text'], NOTES]
        ]
      ],
      colours: [
        ['Applications', 'Stage', 'is', 'Offer', 'green'],
        ['Applications', 'Stage', 'is', 'Interview', 'blue'],
        ['Applications', 'Stage', 'is', 'Closed', 'grey']
      ],
      queries: [['Next steps', 'Applications', ['Job', 'Employer', 'Next step', 'Next date'], [['Next date', 'filled']], { sort: 'Next date' }]],
      reports: [['Applications by stage', 'Applications', 'Stage', {}]]
    },
    {
      id: 'helpdesk',
      name: 'Help desk',
      about: 'Questions and problems from people, who solves them and how',
      group: 'Work',
      more: 'Every question and problem in one place: who asked, who solves it and what was done.',
      inside: ['People, problems and every step taken', 'Open problems, the oldest first', 'Problems by state and by helper'],
      words: 'issues tickets support it service desk',
      tables: [
        ['People', [['Name', 'text', { required: true }], ['Team', 'text'], PHONE, EMAIL, ['Room', 'text']]],
        [
          'Problems',
          [
            ['Problem', 'text', { required: true }],
            link('Asked by', 'People'),
            ['Opened', 'date'],
            list('Urgency', 'Low', 'Normal', 'High'),
            list('State', 'New', 'Being solved', 'Waiting', 'Solved'),
            ['Helper', 'text'],
            ['Details', 'memo'],
            ['Pictures', 'attachment']
          ]
        ],
        ['Steps', [link('Problem', 'Problems', 'delete'), ['Date', 'date'], ['Done by', 'text'], ['What was done', 'memo'], ['Minutes', 'number', least(0)]]]
      ],
      colours: [
        ['Problems', 'Urgency', 'is', 'High', 'red'],
        ['Problems', 'State', 'is', 'Solved', 'green'],
        ['Problems', 'State', 'is', 'New', 'blue']
      ],
      queries: [
        ['Open problems', 'Problems', ['Problem', 'Asked by', 'Opened', 'Urgency', 'State', 'Helper'], [['State', 'isNot', 'Solved']], { sort: 'Opened' }],
        ['Time by problem', 'Steps', ['Problem', 'Minutes:sum'], [], { totals: true }]
      ],
      reports: [
        ['Problems by state', 'Problems', 'State', {}],
        ['Problems by helper', 'Problems', 'Helper', {}]
      ]
    },
    {
      id: 'donations',
      name: 'Donations',
      about: 'People who give, what they gave and what it is for',
      group: 'People',
      more: 'For clubs and charities: who gave, how much, what it is for and who still needs a thank you.',
      inside: ['Givers, projects and gifts', 'Who has not been thanked yet', 'Gifts by project and address labels'],
      words: 'charity fundraising nonprofit gifts club',
      tables: [
        ['Givers', [['Name', 'text', { required: true }], list('Kind', 'Person', 'Company', 'Foundation'), PHONE, EMAIL, ...ADDRESS, NOTES]],
        ['Projects', [['Project', 'text', { required: true }], ['Goal', 'currency', least(0)], ['Starts', 'date'], ['Ends', 'date'], NOTES]],
        [
          'Gifts',
          [link('Giver', 'Givers'), link('Project', 'Projects'), ['Date', 'date'], ['Amount', 'currency', least(0)], list('How', 'Transfer', 'Card', 'Cash', 'Goods'), ['Receipt sent', 'checkbox'], ['Thanked', 'checkbox']]
        ]
      ],
      queries: [
        ['Still to thank', 'Gifts', ['Giver', 'Date', 'Amount'], [['Thanked', 'no']], { sort: 'Date' }],
        ['Total by project', 'Gifts', ['Project', 'Amount:sum'], [], { totals: true }]
      ],
      reports: [
        ['Gifts by project', 'Gifts', 'Project', { Amount: 'sum' }],
        ['Address labels', 'Givers', '', null, '[Name]\n[Street]\n[Town] [State] [Postcode]']
      ]
    },
    {
      id: 'vehicles',
      name: 'Vehicles and service',
      about: 'Cars and vans, their services, fuel and costs',
      group: 'Business',
      more: 'Know when each car or van needs its next service, and what it costs you.',
      inside: ['Vehicles, services and fuel', 'What is due in the next 30 days', 'Costs for every vehicle'],
      words: 'car fleet van maintenance fuel repair',
      tables: [
        [
          'Vehicles',
          [
            ['Vehicle', 'text', { required: true }],
            ['Number plate', 'text'],
            list('Kind', 'Car', 'Van', 'Truck', 'Motorcycle', 'Trailer'),
            ['Driver', 'text'],
            ['Bought', 'date'],
            ['Next service', 'date'],
            ['Insurance until', 'date'],
            NOTES
          ]
        ],
        ['Services', [link('Vehicle', 'Vehicles', 'delete'), ['Date', 'date'], ['Kilometres', 'number', least(0)], ['What was done', 'memo'], ['Garage', 'text'], ['Cost', 'currency', least(0)]]],
        ['Fuel', [link('Vehicle', 'Vehicles', 'delete'), ['Date', 'date'], ['Litres', 'number', least(0)], ['Price', 'currency', least(0)], sum('Total', '[Litres]*[Price]', 'currency')]]
      ],
      queries: [
        ['Service due soon', 'Vehicles', ['Vehicle', 'Driver', 'Next service'], [['Next service', 'nextDays', '30']]],
        ['Service costs', 'Services', ['Vehicle', 'Cost:sum'], [], { totals: true }]
      ],
      reports: [
        ['Service history', 'Services', 'Vehicle', { Cost: 'sum' }],
        ['Fuel used', 'Fuel', 'Vehicle', { Litres: 'sum', Total: 'sum' }]
      ]
    },
    {
      id: 'pipeline',
      name: 'Sales pipeline',
      about: 'Possible sales, how likely they are and what to do next',
      group: 'Business',
      more: 'Follow every possible sale from the first call to the signature, and see what it may be worth.',
      inside: ['Companies, chances and talks', 'What to do this week', 'The worth of every stage'],
      words: 'crm leads opportunities customers deals',
      tables: [
        ['Companies', [['Company', 'text', { required: true }], ['Contact', 'text'], PHONE, EMAIL, ['Website', 'url'], NOTES]],
        [
          'Chances',
          [
            ['Chance', 'text', { required: true }],
            link('Company', 'Companies'),
            list('Stage', 'New', 'Talking', 'Offer sent', 'Won', 'Lost'),
            ['Worth', 'currency', least(0)],
            ['Likely percent', 'number', { rule: { is: 'between', value: '0', to: '100', text: 'This is a number from 0 to 100.' } }],
            sum('Expected', '[Worth]*[Likely percent]/100', 'currency'),
            ['Next step', 'text'],
            ['Next date', 'date']
          ]
        ],
        ['Talks', [link('Chance', 'Chances', 'delete'), ['Date', 'date'], list('How', 'Phone', 'Email', 'Meeting'), ['What was said', 'memo']]]
      ],
      colours: [
        ['Chances', 'Stage', 'is', 'Won', 'green'],
        ['Chances', 'Stage', 'is', 'Offer sent', 'blue'],
        ['Chances', 'Stage', 'is', 'Lost', 'grey']
      ],
      queries: [
        ['To do this week', 'Chances', ['Chance', 'Company', 'Next step', 'Next date'], [['Next date', 'nextDays', '7']], { sort: 'Next date' }],
        ['Worth by stage', 'Chances', ['Stage', 'Chance:count', 'Worth:sum', 'Expected:sum'], [], { totals: true }]
      ],
      reports: [['Chances by stage', 'Chances', 'Stage', { Worth: 'sum', Expected: 'sum' }]]
    },
    // Its tables and examples come from the studio handbook in WordCraft (MIT, see THIRD_PARTY_NOTICES.md).
    {
      id: 'studio',
      name: 'Shared studio',
      about: 'Members, the equipment they share and who has booked it',
      group: 'People',
      more: 'For a studio or a club: who the members are, what everyone owns together and who uses it when.',
      inside: ['Members and equipment', 'Bookings by day', 'What is booked this week'],
      words: 'club makers booking kiln workshop artcraft wordcraft',
      tables: [
        ['Members', [['Member', 'text', { required: true }], ['Makes', 'text'], PHONE, EMAIL, ['Member since', 'date'], list('Cleaning shift', 'First week', 'Second week', 'Third week', 'Fourth week'), NOTES]],
        ['Equipment', [['Equipment', 'text', { required: true }], ['Place', 'text'], ['Steward', 'text'], list('Booking', 'Sign-up sheet', '48 hours before', 'Calendar', 'First come')]],
        ['Bookings', [link('Equipment', 'Equipment'), link('Member', 'Members', 'delete'), ['Day', 'date'], list('When', 'Morning', 'Afternoon', 'Evening'), ['Done', 'checkbox']]]
      ],
      colours: [['Equipment', 'Booking', 'is', '48 hours before', 'amber']],
      queries: [
        ['Booked this week', 'Bookings', ['Equipment', 'Member', 'Day', 'When'], [['Day', 'nextDays', '7']], { sort: 'Day' }],
        ['Used most', 'Bookings', ['Equipment', 'Day:count'], [], { totals: true }]
      ],
      reports: [['Bookings by equipment', 'Bookings', 'Equipment', {}]]
    },
    {
      id: 'timesheets',
      name: 'Time sheets',
      about: 'Who worked on what, for how long and what it costs',
      group: 'Work',
      more: 'Write down the hours of every person on every job, and see what a job has cost so far.',
      inside: ['People with a price for an hour', 'Hours by day and job', 'Cost of every job'],
      words: 'time cards hours billing payroll timesheet',
      tables: [
        ['People', [['Person', 'text', { required: true }], ['Role', 'text'], ['Price per hour', 'currency', least(0)], PHONE, EMAIL]],
        ['Jobs', [['Job', 'text', { required: true }], ['Customer', 'text'], ['Hours planned', 'number', least(0)], list('State', 'Open', 'Waiting', 'Finished')]],
        ['Hours', [link('Person', 'People'), link('Job', 'Jobs', 'delete'), ['Day', 'date'], ['Time spent', 'number', least(0)], ['Rate', 'currency', least(0)], sum('Cost', '[Time spent]*[Rate]', 'currency'), ['What was done', 'text']]]
      ],
      colours: [['Jobs', 'State', 'is', 'Finished', 'green']],
      queries: [['Cost by job', 'Hours', ['Job', 'Time spent:sum', 'Cost:sum'], [], { totals: true }]],
      reports: [['Hours by person', 'Hours', 'Person', { 'Time spent': 'sum', Cost: 'sum' }]]
    }
  ];

  function build(id, { service, query, withExamples = false }) {
    const template = TEMPLATES.find(other => other.id === id);
    if (!template) throw new Error('That template is not there.');
    const key = () => globalThis.crypto.randomUUID();
    const tables = new Map(template.tables.map(([name]) => [name, key()]));
    let db = service.createDatabase({ name: template.name }, { tableId: tables.get(template.tables[0][0]) });
    template.tables.forEach(([name], index) => {
      db = index ? service.addTable(db, { name }, { id: tables.get(name) }) : service.renameTable(db, tables.get(name), name);
    });
    const fields = new Map();
    const fieldOf = (table, name) =>
      fields.get(`${table}.${name}`) ??
      (() => {
        throw new Error(`${template.name}: ${table} has no ${name}.`);
      })();
    for (const [table, columns] of template.tables)
      for (const [name, type, { table: to, onDelete, ...more } = {}] of columns) {
        const id = key();
        fields.set(`${table}.${name}`, id);
        db = service.addField(
          db,
          tables.get(table),
          {
            name,
            type,
            ...more,
            ...(to ? { link: { table: tables.get(to), onDelete } } : {})
          },
          { id }
        );
      }
    for (const [table, formula, text] of template.rules || []) db = service.setTableRule(db, tables.get(table), { formula, text });
    for (const table of new Set((template.colours || []).map(([name]) => name)))
      db = service.setColours(
        db,
        tables.get(table),
        template.colours
          .filter(([name]) => name === table)
          .map(([, field, is, value, colour, line]) => ({
            field: fieldOf(table, field),
            is,
            value,
            colour,
            line
          }))
      );
    if (withExamples) db = examples.addTo(db, template, { service, idOf: (table, field) => (field ? fieldOf(table, field) : tables.get(table)) });
    const tabs = [];
    const keep = (kind, item) => {
      const id = key();
      db = query.keep(db, kind, item, { id });
      return id;
    };
    // Every table has a form. The records that belong to one are shown on its form, so inner forms come first.
    const forms = new Map();
    for (const [table] of template.tables.toReversed()) {
      const parts = template.tables.flatMap(([other, columns]) =>
        columns
          .filter(([, type, more]) => type === 'lookup' && more.table === table && forms.has(other))
          .map(([name]) => ({
            id: key(),
            kind: 'form',
            form: forms.get(other),
            link: fieldOf(other, name)
          }))
      );
      forms.set(
        table,
        keep('forms', {
          name: `${table} form`,
          table: tables.get(table),
          title: table,
          hidden: [],
          across: 2,
          under: false,
          parts
        })
      );
    }
    for (const [table] of template.tables) tabs.push({ what: `forms:${forms.get(table)}`, caption: table });
    for (const [name, table, columns, rules, { totals = false, sort = '' } = {}] of template.queries || []) {
      const item = {
        name,
        table: tables.get(table),
        match: 'all',
        totals,
        top: '',
        columns: columns.map(column => {
          const [field, total = ''] = column.split(':');
          return {
            path: fieldOf(table, field),
            ...(total ? { total } : {}),
            ...(sort === field ? { sort: 'asc' } : {})
          };
        }),
        rules: rules.map(([field, is, value = '', to = '']) => ({
          path: fieldOf(table, field),
          is,
          value,
          to
        }))
      };
      keep('queries', item);
    }
    for (const [name, table, group, totals, text] of template.reports || []) {
      const source = `tables:${tables.get(table)}`;
      const common = {
        name,
        title: name,
        source,
        group: group ? fieldOf(table, group) : '',
        hidden: [],
        details: true
      };
      const id = keep('reports', {
        ...common,
        totals: Object.fromEntries(Object.entries(totals || {}).map(([field, kind]) => [fieldOf(table, field), kind])),
        ...(text ? { labels: { sheet: 'a4-21', size: 11, text } } : {})
      });
      if (!text) tabs.push({ what: `reports:${id}`, caption: name });
    }
    keep('forms', {
      name: 'Start',
      title: template.name,
      nav: { side: 'left', tabs },
      start: true
    });
    return db;
  }

  // What the New page shows. "source" is what a picture is compared with.
  const items = Object.freeze(TEMPLATES.map(({ id, name, group, more, inside, words }) => ({ id, name, group, about: more, inside, words, pictures: 1 })));
  const source = id => {
    const { group, more, inside, words, about, ...rest } = TEMPLATES.find(item => item.id === id);
    return { ...rest, examples: examples.ROWS[id] };
  };

  return Object.freeze({ TEMPLATES, items, source, build });
});

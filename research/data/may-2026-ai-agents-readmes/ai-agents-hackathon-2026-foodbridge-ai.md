FeedForward 🍽️
Bridging the gap between surplus food and those in need
FeedForward is a mobile-first food redistribution platform that connects restaurants, NGOs, and individuals to reduce food waste while fighting hunger. Real-time tracking, easy coordination, and community impact in one app.

📱 Features
For Donors (Restaurants & Individuals)

Post Food Donations - List surplus food items with photos and details
Real-Time Tracking - Track your donation from pickup to delivery
Impact Dashboard - See how much food you've donated and lives impacted
Schedule Pickups - Set convenient times for food collection
Verified Receivers - Donate only to verified NGOs and individuals

For Receivers (NGOs & Individuals)

Discover Donations - Browse available food donations nearby
Instant Notifications - Get alerts for new donations in your area
Request Food - Post requests for specific types of food
Community Support - Connect with other food-insecure families
Ratings & Reviews - Build trust through community feedback

For Delivery Partners

Flexible Work - Accept delivery jobs on your own schedule
Multiple Options - Rapido Bike, Ola Auto, Uber Go, Namma Yatri
Fair Pricing - Transparent rates with sponsored delivery options
Real-Time Navigation - GPS-enabled route optimization
Earn Rewards - Points and bonuses for consistent deliveries

Core Features

🗺️ Location-Based Discovery - Find food donations and NGOs near you
📍 Real-Time GPS Tracking - Track donations from donor to receiver
💬 In-App Chat - Direct messaging between donors and receivers
⭐ Rating System - Community trust through verified reviews
🎯 Smart Matching - AI-powered donor-receiver pairing
🚗 Multi-Delivery Partners - Choose your preferred delivery method
💳 CSR Sponsored Pickups - Corporate sponsorship for free deliveries


🚀 Getting Started
Prerequisites

Node.js 18+ and npm/pnpm
Expo CLI
Android Studio or Xcode (for local builds)
Google Maps API Key

Installation

Clone the repository

bashgit clone https://github.com/yourusername/FeedForward.git
cd FeedForward

Install dependencies

bashpnpm install

Setup environment variables
Create a .env.local file in the artifacts/food-redistribution directory:

envEXPO_PUBLIC_API_URL=http://your-backend-url:3000
EXPO_PUBLIC_GOOGLE_MAPS_KEY=your_google_maps_api_key
EXPO_PUBLIC_DOMAIN=your_domain

Start the development server

bashcd artifacts/food-redistribution
pnpm run dev

Open in Expo Go


Scan the QR code with Expo Go app on your phone
Or press w for web preview


📦 Building the App
Build for Android (APK)

Generate APK

bashcd artifacts/food-redistribution
eas build --platform android --profile production

Download APK
After build completes, you'll get a download link. Install directly on any Android device.

Build for iOS
basheas build --platform ios --profile production

🏗️ Project Structure
FeedForward/
├── artifacts/
│   └── food-redistribution/          # Main Expo app
│       ├── app/                      # Expo Router screens
│       ├── components/               # Reusable React components
│       ├── constants/                # App constants & colors
│       ├── context/                  # State management
│       ├── hooks/                    # Custom React hooks
│       ├── utils/                    # Utility functions
│       ├── server/                   # Backend server
│       └── assets/                   # Images & fonts
├── lib/                              # Shared libraries
├── scripts/                          # Build & utility scripts
└── package.json                      # Workspace configuration

🔌 Tech Stack
Frontend

React Native - Cross-platform mobile app
Expo - React Native framework
Expo Router - File-based routing
React Query - Data fetching & caching
Reanimated - Smooth animations
React Native Maps - Map integration

Backend

Node.js - JavaScript runtime
Express.js - Web framework
MongoDB - NoSQL database
Socket.io - Real-time communication

Services

Google Maps API - Location & maps
Firebase - Authentication & notifications
Stripe - Payment processing


📖 Usage Guide
For Donors

Open app → Sign up as Donor
Click "Post Donation"
Add food details (type, quantity, pickup time)
Upload photos
Select delivery partner
Track in real-time
Mark as delivered

For Receivers

Open app → Sign up as Receiver
Browse "Available Donations" on map
Request food items
Get matched with donor
Receive in-app notification
Rate the experience

For Delivery Partners

Open app → Sign up as Delivery Partner
Accept available pickup jobs
Navigate to donor location
Collect food
Navigate to receiver location
Complete delivery
Earn points & rewards


🛠️ Development
Available Scripts
bash# Development
pnpm run dev              # Start dev server

# Build
pnpm run build            # Build for production
pnpm run typecheck        # Type check with TypeScript

# Backend
pnpm run serve            # Start backend server

# Database
pnpm run migrate          # Run database migrations
API Endpoints
POST   /api/donations          # Create donation
GET    /api/donations          # Get donations (paginated)
GET    /api/donations/:id      # Get donation details
PUT    /api/donations/:id      # Update donation
DELETE /api/donations/:id      # Delete donation

POST   /api/requests           # Create request
GET    /api/requests           # Get requests
PUT    /api/requests/:id       # Update request

POST   /api/bookings           # Create delivery booking
GET    /api/bookings/:id       # Get booking details
PUT    /api/bookings/:id       # Update booking status

🔐 Security

✅ End-to-end encrypted messaging
✅ Verified donor/receiver badges
✅ Secure payment processing with Stripe
✅ Privacy-first location sharing
✅ Rate limiting on API endpoints
✅ Input validation & sanitization


📊 Impact Metrics
Track your community impact:

Food Saved - Total kg of food redistributed
Meals Served - Number of people fed
CO2 Prevented - Environmental impact
Community Points - Gamified engagement


🤝 Contributing
We welcome contributions! Here's how:

Fork the repository
Create a feature branch (git checkout -b feature/amazing-feature)
Commit your changes (git commit -m 'Add amazing feature')
Push to the branch (git push origin feature/amazing-feature)
Open a Pull Request

Code Standards

Use TypeScript for type safety
Follow ESLint rules
Write meaningful commit messages
Test your changes locally


📝 License
This project is licensed under the MIT License - see the LICENSE file for details.

🙋 Support & Feedback

Issues - Report bugs on GitHub Issues
Discussions - Ask questions in GitHub Discussions
Email - support@feedforward.app
Discord - Join our community server


🌍 Roadmap
v2.0 (Coming Soon)

 Web platform for restaurants
 Advanced analytics dashboard
 AI-powered matching algorithm
 Integration with food delivery APIs
 Blockchain-based impact verification

v3.0 (Future)

 IoT integration for temperature monitoring
 AR features for food discovery
 Social features & community leaderboards
 Multi-language support
 Offline-first capability


💡 Our Mission
Food waste is a global crisis. FeedForward empowers communities to redistribute surplus food, reduce waste, and fight hunger together. Every meal matters. Every donation counts.
Together, we're building a world where no food goes to waste and no one goes hungry.

👥 Team
FeedForward is built by passionate developers, designers, and food security advocates committed to making a difference.

🙏 Acknowledgments

Inspired by food rescue movements worldwide
Built with Expo & React Native
Powered by community support


Made with ❤️ for a better tomorrow.
For more information, visit feedforward.app

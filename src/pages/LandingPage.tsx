import Navbar from '../components/layout/Navbar'
import Footer from '../components/layout/Footer'
import Hero from '../components/landing/Hero'
import Benefits from '../components/landing/Benefits'
import UnitsPreview from '../components/landing/UnitsPreview'

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-navy">
      <Navbar />
      <main>
        <Hero />
        <Benefits />
        <UnitsPreview />
      </main>
      <Footer />
    </div>
  )
}

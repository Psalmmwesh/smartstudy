import { Link } from 'react-router'
import { FullScreenMessage } from '../components/FullScreenMessage'
import { buttonStyles } from '../components/ui'

export default function NotFoundPage() {
  return (
    <FullScreenMessage
      title="Page not found"
      actions={
        <Link to="/" className={buttonStyles.primary}>
          Back to the home page
        </Link>
      }
    >
      <p>The page you opened does not exist or has moved.</p>
    </FullScreenMessage>
  )
}

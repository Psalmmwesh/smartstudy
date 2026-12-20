import { useEffect, useState } from 'react'
import { downloadDocument, signedDocumentUrl, type StoredDocument } from '../../lib/storage'
import Modal from '../Modal'
import { Alert, Button, Spinner } from '../ui'
import { Icon } from './icons'

type Props = {
  document: StoredDocument & { title: string; exam_year: number | null }
  onClose: () => void
}

/** Shows a private PDF in an embedded viewer using a ten-minute signed link. */
export default function PdfPreviewModal({ document, onClose }: Props) {
  const [url, setUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    let active = true
    setUrl(null)
    setError(null)
    signedDocumentUrl(document)
      .then((signed) => {
        if (active) setUrl(signed)
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not open this document.')
      })
    return () => {
      active = false
    }
  }, [document.bucket, document.storage_path])

  async function handleDownload() {
    setDownloading(true)
    try {
      await downloadDocument(document)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start the download.')
    }
    setDownloading(false)
  }

  return (
    <Modal
      size="xl"
      title={document.title}
      onClose={onClose}
      actions={
        <Button variant="secondary" className="!px-3 !py-2" loading={downloading} onClick={() => void handleDownload()}>
          <Icon name="download" className="size-4" />
          Download PDF
        </Button>
      }
    >
      {error && (
        <div className="p-5">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {!error && !url && (
        <div className="grid h-full min-h-64 place-items-center text-muted" role="status">
          <span className="flex items-center gap-3">
            <Spinner />
            Opening document
          </span>
        </div>
      )}
      {url && (
        <iframe
          title={`${document.title} (PDF preview)`}
          src={`${url}#view=FitH`}
          className="size-full min-h-[60vh] bg-white"
        />
      )}
    </Modal>
  )
}

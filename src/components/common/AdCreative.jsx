export function AdCreative({ creative }) {
  if (!creative?.length) return null;

  return (
    <div className="ad-creative-gallery">
      {creative.map((media) => (
        !media.url ? (
          <p className="ad-creative-gallery__unavailable" key={media.id} role="status">
            This {media.type === 'video' ? 'video' : 'image'} is unavailable. Please ask the bank to upload it again.
          </p>
        ) : media.type === 'video' ? (
          <video
            key={media.id}
            className="ad-creative-gallery__video"
            controls
            preload="metadata"
            src={media.url}
          >
            Your browser does not support video playback.
          </video>
        ) : (
          <img
            key={media.id}
            className="ad-creative-gallery__image"
            src={media.url}
            alt="Advertisement creative"
            loading="lazy"
          />
        )
      ))}
    </div>
  );
}

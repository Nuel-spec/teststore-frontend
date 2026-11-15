import { useEffect, useState } from 'react';
import { Button } from '../../shared/ui/button';
import { Field } from '../../shared/ui/field';
import { sellerCatalogueApi } from './api';
import { imageValidation } from './contracts';
import type {
  ProductImage,
  SellerProductDetail,
  SellerScope,
} from './contracts';

function PrivateImage({
  owner,
  productId,
  image,
}: {
  owner: SellerScope;
  productId: string;
  image: ProductImage;
}) {
  const query = sellerCatalogueApi.useSellerImageQuery({
    ...owner,
    id: productId,
    imageId: image.id,
  });
  return query.currentData ? (
    <img
      src={query.currentData}
      alt={image.alt}
      width={image.width}
      height={image.height}
    />
  ) : (
    <div className="seller-image-placeholder" role="status">
      {query.isError ? 'Image unavailable' : 'Loading image…'}
    </div>
  );
}
export function ProductImages({
  owner,
  product,
  blocked,
  uploading,
  feedback,
  failed,
  onUpload,
  onRemove,
}: {
  owner: SellerScope;
  product: SellerProductDetail;
  blocked: boolean;
  uploading: boolean;
  feedback: string;
  failed: boolean;
  onUpload: (file: File, alt: string) => Promise<void>;
  onRemove: (imageId: string) => Promise<void>;
}) {
  const [selection, setSelection] = useState<{
      file: File;
      url: string | undefined;
    }>(),
    [previewFailed, setPreviewFailed] = useState(false),
    [alt, setAlt] = useState(''),
    [error, setError] = useState(''),
    [removing, setRemoving] = useState<string>();
  const file = selection?.file;
  useEffect(() => {
    return () => {
      if (selection?.url) URL.revokeObjectURL(selection.url);
    };
  }, [selection]);
  return (
    <section className="seller-catalogue-card" aria-labelledby="images-title">
      <h2 id="images-title">Product images</h2>
      {owner.administrator && <p>Product ID: {product.id}</p>}
      <p>
        {product.images.length} of 8 images. Image changes return the product to
        draft. Draft previews require your authenticated account.
      </p>
      <ul className="seller-image-grid">
        {product.images.map((image) => (
          <li key={image.id}>
            <PrivateImage owner={owner} productId={product.id} image={image} />
            <p>{image.alt}</p>
            {owner.administrator && <p>Image ID: {image.id}</p>}
            <small>
              {image.width} × {image.height} · WebP
            </small>
            {removing === image.id ? (
              <div
                className="seller-action-review"
                role="group"
                aria-label={`Confirm removal of ${image.alt}`}
              >
                <p>Remove this image and return the product to draft?</p>
                <Button
                  disabled={blocked}
                  onClick={async () => {
                    await onRemove(image.id);
                    setRemoving(undefined);
                  }}
                >
                  Confirm removal
                </Button>
                <Button
                  variant="secondary"
                  disabled={blocked}
                  onClick={() => setRemoving(undefined)}
                >
                  Keep image
                </Button>
              </div>
            ) : (
              <Button
                variant="secondary"
                disabled={blocked || !!removing}
                onClick={() => setRemoving(image.id)}
              >
                Remove image: {image.alt}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <form
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          const problem =
            imageValidation(file) ||
            (!alt.trim() || alt.trim().length > 150
              ? 'Enter image alternative text from 1 to 150 characters.'
              : '');
          setError(problem);
          if (!problem && file) await onUpload(file, alt.trim());
        }}
      >
        <fieldset
          disabled={blocked || product.images.length >= 8 || !!removing}
        >
          <legend>Upload an image</legend>
          <Field
            label="Product image file"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const next = event.target.files?.[0];
              const problem = imageValidation(next);
              setError(next ? problem : '');
              setPreviewFailed(false);
              setSelection(
                next
                  ? {
                      file: next,
                      url: problem ? undefined : URL.createObjectURL(next),
                    }
                  : undefined,
              );
            }}
            aria-describedby="upload-help"
          />
          {selection?.url && (
            <figure className="seller-selected-image">
              {!previewFailed && (
                <img
                  src={selection.url}
                  alt="Selected image preview"
                  onError={() => {
                    setPreviewFailed(true);
                    setError(
                      'This image could not be previewed. Choose a valid JPEG, PNG or WebP image.',
                    );
                  }}
                />
              )}
              <figcaption>
                {selection.file.name} · Selected, not uploaded yet
              </figcaption>
            </figure>
          )}
          <Field
            label="Image alternative text"
            value={alt}
            maxLength={150}
            onChange={(event) => setAlt(event.target.value)}
          />
          <p id="upload-help">
            Choose a file, enter alternative text, then select Upload image.{' '}
            JPEG, PNG or WebP, up to 5 MiB. Use a single frame under 16 million
            pixels. The server validates and re-encodes images; source metadata
            is removed.
          </p>
          <Button type="submit" variant="secondary">
            {uploading ? 'Uploading image…' : 'Upload image'}
          </Button>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        {uploading && <p role="status">Uploading image. Please wait…</p>}
        {feedback && (
          <div role={failed ? 'alert' : 'status'}>
            <p>{feedback}</p>
            {failed && (
              <p>
                Further changes are locked. Use Refresh product above, then
                review the images before trying another upload. Do not blindly
                repeat the upload.
              </p>
            )}
          </div>
        )}
      </form>
    </section>
  );
}

import { useEffect, useMemo, useState } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import { categories, channels, liveItems, videos } from "../../data/catalog.js";
import Icon from "../../components/ui/Icon.jsx";
import { Thumbnail } from "../../components/ui/Brand.jsx";
import { listCatalogVideos } from "../../lib/api/videos.js";

function creatorName(video) {
  return typeof video.channel === "string"
    ? video.channel
    : channels[video.channel].name;
}

export default function HomePage() {
  const [category, setCategory] = useState("All");
  const [featureIndex, setFeatureIndex] = useState(0);
  const [uploadedVideos, setUploadedVideos] = useState([]);
  const { query } = useOutletContext();
  const navigate = useNavigate();

  useEffect(() => {
    const timer = window.setInterval(
      () => setFeatureIndex((index) => (index + 1) % 4),
      7000,
    );
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    async function refreshCatalog() {
      try {
        const items = await listCatalogVideos();
        if (active) setUploadedVideos(items);
      } catch {
        // Keep the supplied catalogue available while the API is offline.
      }
    }
    void refreshCatalog();
    const timer = window.setInterval(() => {
      void refreshCatalog();
    }, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const allVideos = useMemo(
    () => [...uploadedVideos, ...videos],
    [uploadedVideos],
  );

  const filteredVideos = useMemo(
    () =>
      allVideos
        .map((video, index) => ({ video, index }))
        .filter(({ video, index }) => {
          const categoryMatches =
            category === "All" ||
            video.category === category ||
            (category === "Recently uploaded" &&
              (video.uploaded || index % 2 === 0)) ||
            (category === "Watched" && !video.uploaded && index % 3 === 0);
          const queryMatches =
            !query ||
            `${video.title} ${creatorName(video)}`
              .toLowerCase()
              .includes(query.toLowerCase());
          return categoryMatches && queryMatches;
        }),
    [allVideos, category, query],
  );

  const featured = videos[featureIndex];
  const openVideo = (video) => navigate(`/watch/${String(video.id)}`);
  const cardKeyDown = (event, video) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openVideo(video);
    }
  };

  return (
    <section className="view on">
      <div className="hero">
        <Thumbnail video={featured} bare onClick={() => openVideo(featured)} />
        <div className="hero-row">
          <div>
            <div className="eyebrow">
              Featured · {featured.category} · {featured.quality}
            </div>
            <h1 style={{ marginTop: 10 }}>{featured.title}</h1>
            <p>
              {channels[featured.channel].name} · {featured.views} views ·{" "}
              {featured.duration}
            </p>
          </div>
          <div className="hero-actions">
            <span className="idx">
              {String(featureIndex + 1).padStart(2, "0")} / 04
            </span>
            <button className="btn primary" onClick={() => openVideo(featured)}>
              <Icon name="play" filled />
              Watch
            </button>
          </div>
        </div>
      </div>
      <div className="tabs">
        {categories.map((item) => (
          <button
            key={item}
            className={`tab ${category === item ? "on" : ""}`}
            onClick={() => setCategory(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="grid">
        {filteredVideos.map(({ video, index }) => (
          <article
            className="card"
            key={video.id}
            role="button"
            tabIndex={0}
            onClick={() => openVideo(video)}
            onKeyDown={(event) => cardKeyDown(event, video)}
          >
            <Thumbnail
              video={video}
              progress={index % 3 === 0 ? 30 + index * 5 : 0}
            />
            <h3>{video.title}</h3>
            <p>
              {creatorName(video)} · {video.views} views · {video.age}
            </p>
          </article>
        ))}
        {filteredVideos.length === 0 && (
          <p style={{ color: "var(--muted)" }}>
            No videos in this category yet.
          </p>
        )}
      </div>
      <h2 className="sec">
        Live <small>Planned. Optional extension using FFmpeg live DASH.</small>
      </h2>
      <div className="live-row">
        {liveItems.map((item) => (
          <article className="card dim" key={item.title}>
            <Thumbnail video={item} live />
            <h3>{item.title}</h3>
            <p>{channels[item.channel].name}</p>
          </article>
        ))}
      </div>
      <div className="note">
        Reserved for the live streaming demo, recommendation shelves and
        trending analytics.
      </div>
    </section>
  );
}

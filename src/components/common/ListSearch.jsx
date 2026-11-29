import { useState } from 'react';

export function useListSearch(items, getSearchText, { live = false } = {}) {
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');

  const filteredItems = query
    ? items.filter((item) => getSearchText(item).toLowerCase().includes(query.toLowerCase()))
    : items;

  const updateSearchText = (value) => {
    setSearchText(value);
    if (live) setQuery(value.trim());
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setQuery(searchText.trim());
  };

  const clearSearch = () => {
    setSearchText('');
    setQuery('');
  };

  return {
    filteredItems,
    searchText,
    setSearchText: updateSearchText,
    submitSearch,
    clearSearch,
    hasSearch: Boolean(query),
  };
}

export function ListSearch({ label, placeholder, search, showClearSearch = true }) {
  return (
    <form className="list-search" role="search" onSubmit={search.submitSearch}>
      <label>
        {label}
        <input
          type="search"
          value={search.searchText}
          onChange={(event) => search.setSearchText(event.target.value)}
          placeholder={placeholder}
        />
      </label>
      <div className="list-search__actions">
        <button type="submit" className="btn">Search</button>
        {showClearSearch && (
          <button
            type="button"
            className="btn ghost"
            onClick={search.clearSearch}
            disabled={!search.searchText && !search.hasSearch}
          >
            Clear search
          </button>
        )}
      </div>
    </form>
  );
}

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Product, ServiceItem } from '../types';
import { fetchPublicProducts, fetchPublicServices } from '../services/catalogService';

interface CatalogContextValue {
  products: Product[];
  services: ServiceItem[];
  isLoadingCatalog: boolean;
  isLoadingProducts: boolean;
  isLoadingServices: boolean;
  productsError: string | null;
  servicesError: string | null;
  refreshCatalog: () => Promise<void>;
  refreshProducts: () => Promise<void>;
  refreshServices: () => Promise<void>;
}

const CatalogContext = createContext<CatalogContextValue>({
  products: [],
  services: [],
  isLoadingCatalog: true,
  isLoadingProducts: true,
  isLoadingServices: true,
  productsError: null,
  servicesError: null,
  refreshCatalog: async () => {},
  refreshProducts: async () => {},
  refreshServices: async () => {}
});

export const CatalogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState<boolean>(true);
  const [isLoadingServices, setIsLoadingServices] = useState<boolean>(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [servicesError, setServicesError] = useState<string | null>(null);

  const refreshProducts = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoadingProducts(true);
    }
    setProductsError(null);
    try {
      const res = await fetchPublicProducts();
      if (res.error) {
        setProductsError(res.error);
        if (!silent) {
          setProducts([]);
        }
      } else {
        setProducts(res.products);
      }
    } finally {
      setIsLoadingProducts(false);
    }
  }, []);

  const refreshServices = useCallback(async (silent = false) => {
    if (!silent) {
      setIsLoadingServices(true);
    }
    setServicesError(null);
    try {
      const res = await fetchPublicServices();
      if (res.error) {
        setServicesError(res.error);
        if (!silent) {
          setServices([]);
        }
      } else {
        setServices(res.services);
      }
    } finally {
      setIsLoadingServices(false);
    }
  }, []);

  const refreshCatalog = useCallback(async () => {
    await Promise.all([refreshProducts(false), refreshServices(false)]);
  }, [refreshProducts, refreshServices]);

  useEffect(() => {
    refreshCatalog();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshProducts(true);
        refreshServices(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [refreshCatalog, refreshProducts, refreshServices]);

  const isLoadingCatalog = isLoadingProducts || isLoadingServices;

  return (
    <CatalogContext.Provider
      value={{
        products,
        services,
        isLoadingCatalog,
        isLoadingProducts,
        isLoadingServices,
        productsError,
        servicesError,
        refreshCatalog,
        refreshProducts: () => refreshProducts(false),
        refreshServices: () => refreshServices(false)
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
};

export const useCatalog = (): CatalogContextValue => useContext(CatalogContext);
